import {
  builtIn,
  decode,
  imageSchema,
  useCatalog,
  writeCatalogs,
  type Catalog,
  type CatalogState,
  type Picture,
} from './catalog'
import { chunkSize, manifest, type Manifest } from './manifest'
import type { Project } from '../domain/graph'

async function sha(s: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
}
const hashes = new WeakMap<Picture, string[]>()
type Transfer = {
  missing?: string[]
  assets?: Manifest
  data?: string
}
type Send<T> = (action: string, options: Record<string, unknown>) => Promise<T>

// Only metadata travels with a project sync. The bridge requests absent chunks
// before publishing revisions, so a retry can resume after a partial upload.
export async function transferAssets<T extends Transfer>(
  call: Send<T>,
  binding: string,
  payload: { projects: Project[]; skip: string[]; base: object },
  trash: Project[],
  snapshot: CatalogState,
) {
  if (!snapshot.ready || snapshot.error) throw Error(snapshot.error || '素材库正在加载，请稍后重试。')
  const chunks = new Map<string, string>()
  const local: Manifest = []
  const pictures = new Map<string, Picture>()
  for (const lib of snapshot.items) {
    if (lib.id === builtIn?.id) continue
    const images: Manifest[number]['images'] = []
    for (const img of lib.images) {
      if (img.kind === 'atlas') throw Error('自定义素材类型不受支持。')
      const parts = hashes.get(img) ?? []
      for (let i = 0; i < img.src.length; i += chunkSize) {
        const data = img.src.slice(i, i + chunkSize)
        const id = parts[i / chunkSize] ?? (await sha(data))
        if (!parts[i / chunkSize]) parts.push(id)
        chunks.set(id, data)
      }
      hashes.set(img, parts)
      pictures.set(img.id, img)
      images.push({ id: img.id, name: img.name, kind: img.kind, chunks: parts })
    }
    local.push({
      id: lib.id,
      name: lib.name,
      version: snapshot.meta.versions[lib.id] ?? 1,
      images,
      removed: snapshot.meta.removed[lib.id] ?? [],
    })
  }
  const keep = new Set<string>()
  for (const p of trash)
    for (const n of p.nodes)
      for (const id of [n.media?.background, n.media?.portrait]) if (id && pictures.has(id)) keep.add(id)
  const request = () =>
    call('sync', { binding, payload: { ...payload, assets: local, keep: [...keep] } })
  let result = await request()
  if (result.missing?.length) {
    for (const id of result.missing) {
      const data = chunks.get(id)
      if (!data) throw Error('缺少待上传的素材分块。')
      await call('asset', { binding, payload: { id, data } })
    }
    result = await request()
    if (result.missing) throw Error('素材上传尚未完成，请重新同步。')
  }
  const incoming = manifest.parse(result.assets)
  const changes: Catalog[] = []
  const versions: Record<string, number> = {}
  const previous = new Map(local.map((lib) => [lib.id, lib]))
  for (const lib of incoming) {
    const before = previous.get(lib.id)
    previous.delete(lib.id)
    versions[lib.id] = lib.version
    if (before && JSON.stringify(before) === JSON.stringify(lib)) continue
    const images: Picture[] = []
    for (const { chunks: ids, ...info } of lib.images) {
      const existing = pictures.get(info.id)
      if (existing) {
        if (JSON.stringify(hashes.get(existing)) !== JSON.stringify(ids))
          throw Error('素材内容不一致，已保留本地图片。')
        images.push(existing)
        continue
      }
      const parts: string[] = []
      for (const id of ids) {
        let data = chunks.get(id)
        if (!data) {
          data = (await call('asset', { binding, payload: { id } })).data
          if (!data || (await sha(data)) !== id) throw Error('素材下载校验失败，请重试。')
          chunks.set(id, data)
        }
        parts.push(data)
      }
      const img = imageSchema.parse({ ...info, src: parts.join('') })
      await decode(img.src)
      hashes.set(img, ids)
      images.push(img)
    }
    changes.push({ id: lib.id, name: lib.name, images })
  }
  if (previous.size) throw Error('云端返回的素材库不完整，已保留本地素材。')
  return {
    result,
    async save() {
      if (snapshot !== useCatalog.getState()) throw Error('同步期间素材库有修改，请再次同步。')
      if (changes.length || snapshot.meta.pending)
        await writeCatalogs(snapshot, changes, { ...snapshot.meta, pending: 0, versions, removed: {} })
    },
  }
}
export type { Transfer }
