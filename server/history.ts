import { createHash } from 'node:crypto'
import { id } from '../src/domain/projectFile.ts'
import type { Bucket } from './revisions.ts'

export const hash = (data: string) => createHash('sha256').update(data).digest('hex')
const pattern = /^([\w-]{1,80})\/(0|[a-f0-9]{64})\.([a-f0-9]{64})\.(json|trash|purge)$/
type Kind = 'json' | 'trash' | 'purge'
export type Revision = { origin: string; rev: string; parent: string; key: string; kind: Kind }

function parse(key: string): Revision {
  const m = pattern.exec(key)
  if (!m) throw Error('invalid history')
  const [, origin, parent, rev, kind] = m
  id.parse(origin)
  if (kind !== 'json' && hash(parent + ':' + kind) !== rev) throw Error('invalid history')
  return { origin, parent, rev, key, kind: kind as Kind }
}

// Indexes contain only the chain of object names, never a project body. They
// retain the exact branching order for offline devices and have immutable keys.
export async function readHistory(bucket: Bucket, keys: string[]) {
  const files = new Set(keys.filter((k) => pattern.test(k)))
  const all = new Set(files)
  const indexes = new Map<string, string>()
  for (const key of keys) {
    const m = /^history\/([\w-]{1,80})\/([a-f0-9]{64})\.json$/.exec(key)
    if (!m) continue
    const data = await bucket.get(key)
    if (hash(data) !== m[2]) throw Error('corrupt version')
    const path = JSON.parse(data)
    if (!Array.isArray(path) || !path.length) throw Error('invalid history')
    let parent = '0'
    let tip = ''
    for (const entry of path) {
      if (typeof entry !== 'string') throw Error('invalid history')
      tip = m[1] + '/' + parent + '.' + entry
      parent = parse(tip).rev
      all.add(tip)
    }
    indexes.set(tip, key)
  }
  const byRev = new Map<string, Revision>()
  function add(key: string) {
    const r = parse(key)
    const k = r.origin + '/' + r.rev
    if (byRev.has(k)) throw Error('invalid history')
    byRev.set(k, r)
    return r
  }
  for (const k of all) add(k)
  function find(origin: string, rev: string) {
    return byRev.get(origin + '/' + rev)
  }
  function parent(r: Revision) {
    const prev = find(r.origin, r.parent)
    if (!prev) throw Error('incomplete history')
    return prev
  }
  async function archive(tip: Revision) {
    if (indexes.has(tip.key)) return
    const path: string[] = []
    let r = tip
    for (;;) {
      path.push(r.rev + '.' + r.kind)
      if (r.parent === '0') break
      r = parent(r)
    }
    const data = JSON.stringify(path.reverse())
    const key = 'history/' + tip.origin + '/' + hash(data) + '.json'
    await bucket.put(key, data)
    indexes.set(tip.key, key)
  }
  async function write(origin: string, prev: string, kind: Kind, data = '{}') {
    // Both devices must create the same chain even when one syncs both
    // actions at once and the other only moves the project to trash.
    if (kind === 'purge' && find(origin, prev)?.kind === 'json') {
      const trash = hash(prev + ':trash')
      if (!find(origin, trash)) add(origin + '/' + prev + '.' + trash + '.trash')
      prev = trash
    }
    const rev = hash(prev + ':' + (kind === 'json' ? data : kind))
    const existing = find(origin, rev)
    if (existing) return existing
    const key = origin + '/' + prev + '.' + rev + '.' + kind
    const r = add(key)
    if (kind === 'purge') {
      // The index itself records deletion, leaving no project files behind.
      await archive(r)
    } else {
      await bucket.put(key, data)
      files.add(key)
    }
    return r
  }
  // A delete racing an edit keeps the original ID deleted and the edit as
  // an independent fork. Existing JSON siblings keep their legacy sort order.
  function heads() {
    const children = new Map<string, Revision[]>(),
      roots = new Set<string>()
    const result = new Map<string, Revision>()
    for (const r of byRev.values()) {
      roots.add(r.origin)
      const k = r.origin + '/' + r.parent
      if (!children.has(k)) children.set(k, [])
      children.get(k)!.push(r)
    }
    const stack = [...roots].map((origin) => ({ local: origin, origin, rev: '0' }))
    const visited = new Set<string>()
    while (stack.length) {
      const { local, origin, rev } = stack.pop()!
      const key = origin + '/' + rev
      if (visited.has(key)) throw Error('invalid history')
      visited.add(key)
      const rows = children.get(key) ?? []
      rows.sort(
        (a, b) => Number(a.kind === 'json') - Number(b.kind === 'json') || (a.rev < b.rev ? -1 : 1),
      )
      for (const [i, child] of rows.entries()) {
        const branch = i === 0 ? local : 'fork-' + child.rev
        if (i && roots.has(branch)) throw Error('ambiguous history')
        result.set(branch, child)
        stack.push({ local: branch, origin, rev: child.rev })
      }
    }
    if (visited.size !== byRev.size + roots.size) throw Error('incomplete history')
    for (const head of result.values()) {
      if (head.kind === 'purge' && indexes.has(head.key)) continue
      if (!files.has(head.key) || (head.kind === 'trash' && !files.has(parent(head).key)))
        throw Error('incomplete history')
    }
    return result
  }
  async function compact(latest: Map<string, Revision>, origins: Set<string>) {
    const keep = new Set<string>()
    const needed = new Set<string>()
    for (const head of latest.values()) {
      if (!origins.has(head.origin)) continue
      if (head.kind === 'purge') {
        needed.add(head.key)
        continue
      }
      keep.add(head.key)
      let r = head
      const limit = head.kind === 'json' ? 3 : 2
      for (let n = 1; n < limit && r.parent !== '0'; n++) {
        r = parent(r)
        if (!files.has(r.key) || r.kind !== 'json') break
        keep.add(r.key)
      }
    }
    const obsolete = [...files].filter((k) => origins.has(k.split('/')[0]) && !keep.has(k))
    if (!obsolete.length) return 0
    if (!bucket.remove) throw Error('missing delete')
    // Publish the replacement lineage before deleting anything. An interrupted
    // cleanup leaves a readable union of old and new keys and can be retried.
    for (const key of keep) {
      const r = parse(key)
      if (r.parent === '0') continue
      const prev = parent(r)
      if (keep.has(prev.key) || needed.has(prev.key)) continue
      needed.add(prev.key)
      await archive(prev)
    }
    for (const [tip, key] of indexes)
      if (origins.has(tip.split('/')[0]) && !needed.has(tip)) await bucket.remove(key)
    for (const key of obsolete) await bucket.remove(key)
    return obsolete.length
  }
  return { heads, find, parent, write, compact }
}
