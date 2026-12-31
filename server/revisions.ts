import { z } from 'zod'
import { id, parseFile, projectSchema, toFile, freeName } from '../src/domain/projectFile.ts'
import type { Project } from '../src/domain/graph.ts'
import { hash, readHistory, type Revision } from './history.ts'
export interface Bucket {
  list: () => Promise<string[]>
  get: (key: string) => Promise<string>
  put: (key: string, data: string) => Promise<void>
  remove?: (key: string) => Promise<void>
}
// Recognize untouched starter workspaces from older versions without shipping their contents.
const legacyDefaults = new Set([
  '85371e67b87b2da6488662e9c05afe8864d16abeee86457ea40e7e05f623e7e0',
  'e83909000d6fa3ea3fba0ba51c05252ebdfffc90f820114857dff33540e96fa4',
])
const digest = (p: Project) => hash(JSON.stringify(toFile(p)))
const hex = z.string().regex(/^[a-f0-9]{64}$/)
const baseSchema = z.record(id, z.strictObject({ origin: id, rev: hex, digest: hex }))
export const requestSchema = z.strictObject({
  projects: z.array(projectSchema),
  skip: z.array(id),
  base: baseSchema,
  changes: z.record(id, z.enum(['trash', 'purge', 'restore'])).optional(),
})
type Request = z.infer<typeof requestSchema>
export async function synchronize(bucket: Bucket, request: Request) {
  const { projects, skip, base, changes = {} } = requestSchema.parse(request)
  const history = await readHistory(bucket, await bucket.list())
  const before = history.heads()
  const local = new Map(projects.map((p) => [p.id, p]))
  const hidden = new Set(skip)
  const cleanup = new Set<string>()
  const blocked = new Set<string>()
  let uploaded = 0,
    downloaded = 0,
    conflicts = 0
  const cached = new Map<string, Project>()
  async function load(r: Revision) {
    if (r.kind !== 'json') throw Error('invalid history')
    if (cached.has(r.rev)) return cached.get(r.rev)!
    const data = await bucket.get(r.key)
    if (hash(r.parent + ':' + data) !== r.rev) throw Error('corrupt version')
    const p = parseFile(JSON.parse(data))
    cached.set(r.rev, p)
    return p
  }
  // Absence is never a delete. Only act on an explicit instruction for a
  // revision this device has actually seen in this bucket and prefix.
  for (const [key, action] of Object.entries(changes)) {
    if (action === 'restore') continue
    const last = base[key],
      head = before.get(key)
    if (
      !last ||
      !head ||
      local.has(key) ||
      hidden.has(key) !== (action === 'trash') ||
      last.origin !== head.origin
    )
      throw Error('missing base')
    if (head.kind === action || head.kind === 'purge') {
      cleanup.add(head.origin)
      continue
    }
    // A permanent delete can follow an unacknowledged move to trash.
    if (head.rev !== last.rev && !(head.kind === 'trash' && head.parent === last.rev)) {
      blocked.add(key)
      continue
    }
    await history.write(head.origin, head.rev, action)
    cleanup.add(head.origin)
  }
  for (const p of projects) {
    const last = base[p.id],
      head = before.get(p.id)
    const restore =
      changes[p.id] === 'restore' &&
      head?.kind === 'trash' &&
      (head.rev === last?.rev || head.parent === last?.rev)
    if (changes[p.id] === 'restore' && head?.kind === 'json' && head.parent === last?.rev)
      cleanup.add(head.origin)
    if (
      !restore &&
      last &&
      last.digest === digest(p) &&
      head &&
      !(head.kind === 'purge' && changes[p.id] === 'restore')
    )
      continue
    if (!last && head) {
      if (legacyDefaults.has(digest(p))) continue
      if (head.kind === 'json' && digest(await load(head)) === digest(p)) continue
    }
    if (head && head.kind !== 'json' && !restore) {
      // Save an offline edit independently. Attaching it to a compacted
      // ancestor could change sibling order and bring a deleted ID back.
      const copyId = 'saved-' + hash(p.id + ':' + digest(p))
      if (!before.has(copyId)) {
        const copy = { ...p, id: copyId, name: p.name.slice(0, 22) + ' · 冲突副本' }
        const r = await history.write(copyId, '0', 'json', JSON.stringify(toFile(copy)))
        cached.set(r.rev, copy)
        uploaded++
        conflicts++
      }
      continue
    }
    const origin = last?.origin ?? p.id,
      parent = restore ? head.rev : (last?.rev ?? '0')
    if (last && !history.find(origin, parent)) throw Error('missing base')
    const data = JSON.stringify(toFile(p))
    const rev = hash(parent + ':' + data)
    if (!history.find(origin, rev)) {
      await history.write(origin, parent, 'json', data)
      uploaded++
    }
    cleanup.add(origin)
    cached.set(rev, p)
  }
  const updated = history.heads()
  const next = { ...base }
  const trashed: Project[] = [],
    purged: string[] = []
  for (const [key, r] of updated) {
    const last = base[key],
      old = local.get(key)
    if (r.kind !== 'json') {
      local.delete(key)
      if (r.kind === 'purge') {
        if (last?.rev !== r.rev || old || hidden.has(key)) purged.push(key)
        next[key] = { origin: r.origin, rev: r.rev, digest: r.rev }
      } else {
        if (last?.rev === r.rev && hidden.has(key)) continue
        const source = await load(history.parent(r))
        const p =
          old && last?.rev === r.parent && last.digest === digest(old) ? old : { ...source, id: key }
        trashed.push(p)
        next[key] = { origin: r.origin, rev: r.rev, digest: digest(p) }
      }
      continue
    }
    const restored = last && history.find(last.origin, last.rev)?.kind === 'trash'
    if (!blocked.has(key) && !restored) {
      if (hidden.has(key)) continue
      if (!old && last) {
        // Pre-upgrade local purges had no server instruction. Let the user
        // review the remaining cloud copy in trash before deleting it.
        const p = { ...(await load(r)), id: key }
        trashed.push(p)
        next[key] = { origin: r.origin, rev: r.rev, digest: digest(p) }
        continue
      }
    }
    if (old && last?.rev === r.rev && last.digest === digest(old)) continue
    const source = await load(r)
    const isFork = key !== source.id
    const p = { ...source, id: key }
    if (isFork) {
      p.name = p.name.slice(0, 22) + ' · 冲突副本'
      if (!last) conflicts++
    }
    p.name = freeName(
      [...local.values()].filter((n) => n.id !== key),
      p.name,
    )
    if (!old || digest(p) !== digest(old)) {
      downloaded++
      local.set(key, p)
    }
    next[key] = { origin: r.origin, rev: r.rev, digest: digest(p) }
  }
  const cleaned = await history.compact(updated, cleanup)
  return {
    projects: [...local.values()],
    base: next,
    uploaded,
    downloaded,
    conflicts,
    trashed,
    purged,
    cleaned,
    blocked: blocked.size,
  }
}
