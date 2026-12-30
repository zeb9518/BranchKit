import { createHash } from 'node:crypto'
import { z } from 'zod'
import { id, parseFile, projectSchema, toFile, freeName } from '../src/domain/projectFile.ts'
import { example, type Project } from '../src/domain/graph.ts'
export interface Bucket {
  list: () => Promise<string[]>
  get: (key: string) => Promise<string>
  put: (key: string, data: string) => Promise<void>
}
const hash = (data: string) => createHash('sha256').update(data).digest('hex')
const digest = (p: Project) => hash(JSON.stringify(toFile(p)))
const hex = z.string().regex(/^[a-f0-9]{64}$/)
const baseSchema = z.record(id, z.strictObject({ origin: id, rev: hex, digest: hex }))
export const requestSchema = z.strictObject({
  projects: z.array(projectSchema),
  skip: z.array(id),
  base: baseSchema,
})
type Request = z.infer<typeof requestSchema>
type Revision = { origin: string; rev: string; parent: string; key: string }

// Keys are immutable. Sibling revisions mean two devices edited the same base.
// The first branch keeps the original ID. Other branches have stable independent IDs.
function heads(keys: string[]) {
  const children = new Map<string, Revision[]>(),
    roots = new Set<string>()
  const result = new Map<string, Revision>()
  for (const key of new Set(keys.sort())) {
    const m = /^([\w-]{1,80})\/(0|[a-f0-9]{64})\.([a-f0-9]{64})\.json$/.exec(key)
    if (!m) continue
    const [, origin, parent, rev] = m
    id.parse(origin)
    roots.add(origin)
    const k = origin + '/' + parent
    if (!children.has(k)) children.set(k, [])
    children.get(k)!.push({ origin, parent, rev, key })
  }
  const stack = [...roots].map((origin) => ({
    local: origin,
    origin,
    rev: '0',
  }))
  const visited = new Set<string>()
  while (stack.length) {
    const { local, origin, rev } = stack.pop()!
    const key = origin + '/' + rev
    if (visited.has(key)) throw Error('invalid history')
    visited.add(key)
    for (const [i, child] of (children.get(key) ?? []).entries()) {
      const branch = i === 0 ? local : 'fork-' + child.rev
      if (i && roots.has(branch)) throw Error('ambiguous history')
      result.set(branch, child)
      stack.push({ local: branch, origin, rev: child.rev })
    }
  }
  if (visited.size !== childrenCount(children) + roots.size) throw Error('incomplete history')
  return result
}
function childrenCount(map: Map<string, Revision[]>) {
  let count = 0
  for (const rows of map.values()) count += rows.length
  return count
}
export async function synchronize(bucket: Bucket, request: Request) {
  const { projects, skip, base } = requestSchema.parse(request)
  const keys = await bucket.list()
  const before = heads(keys)
  const local = new Map(projects.map((p) => [p.id, p]))
  const hidden = new Set(skip)
  let uploaded = 0,
    downloaded = 0,
    conflicts = 0
  const cached = new Map<string, Project>()
  async function load(r: Revision) {
    if (cached.has(r.rev)) return cached.get(r.rev)!
    const data = await bucket.get(r.key)
    if (hash(r.parent + ':' + data) !== r.rev) throw Error('corrupt version')
    const p = parseFile(JSON.parse(data))
    cached.set(r.rev, p)
    return p
  }
  for (const p of projects) {
    const last = base[p.id],
      head = before.get(p.id)
    if (last && last.digest === digest(p) && head) continue
    if (!last && head) {
      if (
        (p.id === 'branchkit-life' || p.id === 'branchkit-cultivation') &&
        digest(example(p.id === 'branchkit-life')) === digest(p)
      )
        continue
      if (digest(await load(head)) === digest(p)) continue
    }
    const origin = last?.origin ?? p.id,
      parent = last?.rev ?? '0'
    if (last && !keys.some((k) => k.startsWith(origin + '/') && k.endsWith('.' + parent + '.json')))
      throw Error('missing base')
    const data = JSON.stringify(toFile(p))
    const rev = hash(parent + ':' + data)
    const key = origin + '/' + parent + '.' + rev + '.json'
    if (!keys.includes(key)) {
      await bucket.put(key, data)
      uploaded++
      keys.push(key)
    }
    cached.set(rev, p)
  }
  const updated = heads(keys)
  const next = { ...base }
  for (const [key, r] of updated) {
    const last = base[key],
      old = local.get(key)
    if (hidden.has(key) || (!old && last)) continue
    if (old && last?.rev === r.rev && last.digest === digest(old)) continue
    const source = await load(r)
    const isFork = key !== source.id
    let p = { ...source, id: key }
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
  return {
    projects: [...local.values()],
    base: next,
    uploaded,
    downloaded,
    conflicts,
  }
}
