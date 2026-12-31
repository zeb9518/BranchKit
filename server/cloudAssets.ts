import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  chunkSchema,
  digestSchema,
  imageRecord,
  manifest,
  title,
  uuid,
  type Manifest,
} from '../src/assets/manifest.ts'
import { synchronize, requestSchema, type Bucket } from './revisions.ts'
import { CloudFailure } from './cloudErrors.ts'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const chunkKey = (id: string) => 'assets/chunks/' + id + '.json'
const transfer = z.strictObject({ id: digestSchema, data: chunkSchema.optional() })
export async function assetChunk(bucket: Bucket, payload: unknown) {
  const { id, data } = transfer.parse(payload)
  const key = chunkKey(id)
  if (data !== undefined) {
    if (hash(data) !== id) throw new CloudFailure('上传的素材分块校验失败，请重试。')
    await bucket.put(key, JSON.stringify(data))
    return { id }
  }
  const part = chunkSchema.parse(JSON.parse(await bucket.get(key)))
  if (hash(part) !== id) throw new CloudFailure('下载的素材分块校验失败，未覆盖本地素材。')
  return { id, data: part }
}

const request = requestSchema.extend({
  assets: manifest.optional(),
  // Keep pictures referenced by local edits in the recycle bin.
  keep: z.array(uuid).optional(),
})
type Entry = { key: string; digest: string }
type Remote = { label?: Entry & { version: number }; images: Map<string, Entry>; removed: Set<string> }

// Image IDs are immutable. Separate additions and removal markers let concurrent
// imports into the same library converge without changing project references.
function index(keys: Set<string>) {
  const libs = new Map<string, Remote>()
  for (const key of keys) {
    const match = /^assets\/([^/]+)\/(names|images|removed)\/([^/]+)\.json$/.exec(key)
    if (!match) continue
    const [, lib, kind, file] = match
    uuid.parse(lib)
    if (!libs.has(lib)) libs.set(lib, { images: new Map(), removed: new Set() })
    const item = libs.get(lib)!
    if (kind === 'removed') {
      item.removed.add(uuid.parse(file))
      continue
    }
    const [id, part] = file.split('.')
    const digest = digestSchema.parse(part)
    if (kind === 'names') {
      const version = z.coerce.number().int().positive().parse(id)
      const old = item.label
      if (!old || version > old.version || (version === old.version && digest > old.digest))
        item.label = { version, digest, key }
    } else {
      uuid.parse(id)
      if (item.images.has(id)) throw new CloudFailure('云端存在编号相同、内容不同的素材，请检查素材库。')
      item.images.set(id, { digest, key })
    }
  }
  return libs
}
export async function syncWorkspace(bucket: Bucket, payload: unknown) {
  const { assets, keep, ...projects } = request.parse(payload)
  if (!assets) return synchronize(bucket, projects)
  const keys = new Set(await bucket.list())
  const missing = new Set<string>()
  for (const lib of assets)
    for (const image of lib.images)
      for (const id of image.chunks) if (!keys.has(chunkKey(id))) missing.add(id)
  // Publish metadata and projects only after all their bytes have arrived.
  if (missing.size) return { missing: [...missing] }

  const remote = index(keys)
  async function put(key: string, body: string) {
    if (keys.has(key)) return
    await bucket.put(key, body)
    keys.add(key)
  }
  async function read(entry: Entry) {
    const body = await bucket.get(entry.key)
    if (hash(body) !== entry.digest) throw new CloudFailure('云端素材信息校验失败，已保留本地素材。')
    return JSON.parse(body)
  }
  for (const lib of assets) {
    const root = 'assets/' + lib.id + '/'
    const old = remote.get(lib.id)
    const name = JSON.stringify(lib.name)
    if (!old?.label || lib.version >= old.label.version)
      await put(root + 'names/' + lib.version + '.' + hash(name) + '.json', name)
    for (const img of lib.images) {
      const data = JSON.stringify(img)
      const key = root + 'images/' + img.id + '.' + hash(data) + '.json'
      if (old?.images.has(img.id) && !keys.has(key))
        throw new CloudFailure('「' + img.name + '」与云端素材编号相同但内容不同，已停止同步。')
      await put(key, data)
    }
    for (const id of lib.removed) await put(root + 'removed/' + id + '.json', '{}')
  }
  const merged = index(keys)
  const local = new Map(assets.map((lib) => [lib.id, lib]))
  const result = await synchronize({ ...bucket, list: async () => [...keys] }, projects)
  const used = new Set(keep)
  for (const p of [...result.projects, ...result.trashed, ...projects.projects])
    for (const n of p.nodes)
      for (const id of [n.media?.portrait, n.media?.background]) if (id) used.add(id)

  const next: Manifest = []
  for (const [id, lib] of merged) {
    const label = lib.label
    if (!label) throw new CloudFailure('云端素材库缺少名称，请检查同步目录。')
    const old = local.get(id)
    const name =
      old && hash(JSON.stringify(old.name)) === label.digest ? old.name : title.parse(await read(label))
    const byId = new Map(old?.images.map((img) => [img.id, img]))
    const images: Manifest[number]['images'] = []
    // Keep local ordering when the bucket returns keys in a different order.
    for (const key of new Set([...byId.keys(), ...lib.images.keys()])) {
      if (lib.removed.has(key) && !used.has(key)) continue
      const img = byId.get(key) ?? imageRecord.parse(await read(lib.images.get(key)!))
      if (img.id !== key || img.chunks.some((part) => !keys.has(chunkKey(part))))
        throw new CloudFailure('云端素材不完整，请从有原图的设备重新同步。')
      images.push(img)
    }
    next.push({ id, name, version: label.version, images, removed: [] })
  }
  return { ...result, assets: manifest.parse(next) }
}
