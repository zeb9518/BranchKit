import { create } from 'zustand'
import { z } from 'zod'
import { imageInfo, uuid, title } from './manifest'
import type { Project } from '../domain/graph'
import { places, cast } from '../wenxian/world'
import { roster, sheets } from '../wenxian/atlas'

export const imageSchema = imageInfo.extend({
  src: z.string().regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
})
const librarySchema = z.object({
  id: uuid,
  name: title,
  images: z.array(imageSchema),
})
export type Picture = {
  id: string
  name: string
  kind: 'background' | 'portrait' | 'atlas'
  src: string
}
export type Catalog = { id: string; name: string; images: Picture[] }
export const builtIn: Catalog = {
  id: 'wenxian',
  name: '凡人问仙 · 水墨',
  images: [
    ...Object.entries(places).map(([k, name]) => ({
      id: 'bg-' + k,
      kind: 'background' as const,
      name,
      src: './wenxian/bg-' + k + '.webp',
    })),
    ...Object.entries(cast).map(([k, name]) => ({
      id: 'actor-' + k,
      kind: 'portrait' as const,
      name,
      src: './wenxian/actor-' + k + '.webp',
    })),
    ...sheets.map((id) => ({
      id,
      kind: 'atlas' as const,
      name:
        roster
          .filter((r) => r.poses.some((f) => f.sheet === id))
          .map((r) => r.name)
          .join(' · ') + (id.endsWith('-poses') ? ' · 姿态' : ''),
      src: './wenxian/' + id + '.webp',
    })),
  ],
}
export const baseLibrary = (p: Project) => !!p.player || p.id === 'wenxian-v01'
export const bound = (p: Project, id: string) =>
  (baseLibrary(p) && id === builtIn.id) || !!p.libraries?.includes(id)
export const uses = (p: Project, id: string) =>
  p.nodes.some((n) => n.media?.background === id || n.media?.portrait === id)
export function available(p: Project, catalogs: Catalog[]) {
  return catalogs.filter((c) => bound(p, c.id)).flatMap((c) => c.images)
}
// A reserved non-UUID key keeps sync state in the same transaction as the images.
// Existing v1 databases contain just library rows and need no upgrade.
const metaId = '@sync'
const initialMeta = {
  id: metaId,
  stamp: '',
  pending: 0,
  versions: {} as Record<string, number>,
  removed: {} as Record<string, string[]>,
}
type Meta = typeof initialMeta
export type CatalogState = { items: Catalog[]; ready: boolean; error: string; meta: Meta }
export const useCatalog = create<CatalogState>(() => ({
  items: [builtIn],
  ready: false,
  error: '',
  meta: initialMeta,
}))
let db: Promise<IDBDatabase> | undefined
function database() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('branchkit.art.v1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('libraries', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
export async function loadCatalog() {
  try {
    const base = await database()
    const req = base.transaction('libraries').objectStore('libraries').getAll()
    const rows = await new Promise<(Catalog | Meta)[]>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    const meta = rows.find((c): c is Meta => c.id === metaId) ?? initialMeta
    const custom = rows.filter((c): c is Catalog => c.id !== metaId)
    useCatalog.setState({ items: [builtIn, ...custom], ready: true, error: '', meta })
  } catch {
    useCatalog.setState({ ready: true, error: '无法读取浏览器素材库，请检查本地存储权限。' })
  }
}
export async function writeCatalogs(snapshot: CatalogState, changes: Catalog[], meta: Meta) {
  const base = await database()
  const updated = { ...meta, stamp: crypto.randomUUID() }
  await new Promise<void>((resolve, reject) => {
    const tx = base.transaction('libraries', 'readwrite')
    const store = tx.objectStore('libraries')
    const current = store.get(metaId)
    current.onsuccess = () => {
      if ((current.result?.stamp ?? '') !== snapshot.meta.stamp) {
        tx.abort()
        reject(Error('素材库已在其他页面修改，请刷新后重试。'))
        return
      }
      for (const row of changes) store.put(row)
      store.put(updated)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(Error('素材库保存失败，请检查浏览器剩余空间。'))
  })
  const items = new Map(snapshot.items.map((lib) => [lib.id, lib]))
  for (const lib of changes) items.set(lib.id, lib)
  useCatalog.setState({ items: [...items.values()], meta: updated })
}
export async function saveCatalog(item: Catalog, previous?: Catalog) {
  const data = librarySchema.parse(item)
  const state = useCatalog.getState()
  const old = state.items.find((lib) => lib.id === data.id)
  if (!state.ready || state.error || old !== previous) throw Error('素材库已更新，请重新选择后再操作。')
  const versions = { ...state.meta.versions }
  if (old && old.name !== data.name) versions[data.id] = (versions[data.id] ?? 1) + 1
  const removed = { ...state.meta.removed }
  const ids = new Set(data.images.map((img) => img.id))
  const deleted = old?.images.filter((img) => !ids.has(img.id)).map((img) => img.id) ?? []
  if (deleted.length) removed[data.id] = [...(removed[data.id] ?? []), ...deleted]
  await writeCatalogs(state, [data], { ...state.meta, versions, removed, pending: Date.now() })
}
export async function importLibrary(file: File) {
  const parsed = librarySchema.safeParse(JSON.parse(await file.text()))
  if (!parsed.success) throw Error('请选择有效的 BranchKit 素材库备份')
  const lib = parsed.data
  const { items } = useCatalog.getState()
  if (items.some((c) => c.id === lib.id)) throw Error('本机已有这份素材库，未覆盖现有内容')
  const ids = new Set(items.flatMap((c) => c.images.map((img) => img.id)))
  for (const image of lib.images) {
    if (ids.has(image.id)) throw Error('图片编号重复，无法导入')
    ids.add(image.id)
    await decode(image.src)
  }
  await saveCatalog(lib)
  return lib.id
}
export async function decode(src: string) {
  const image = new Image()
  image.src = src
  try {
    await image.decode()
  } catch {
    throw Error('图片无法读取，请使用 PNG、JPEG 或 WebP')
  }
}
export async function picture(file: File, kind: 'background' | 'portrait'): Promise<Picture> {
  if (!['image/webp', 'image/jpeg', 'image/png'].includes(file.type))
    throw Error('支持 PNG、JPEG 和 WebP')
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
  await decode(src)
  return {
    id: crypto.randomUUID(),
    kind,
    name:
      file.name
        .replace(/\.[^.]+$/, '')
        .slice(0, 40)
        .trim() || '未命名',
    src,
  }
}
export function referenced(p: Project, items: Catalog[], strict = false) {
  const files: Record<string, string> = Object.create(null)
  const byId = new Map(available(p, items).map((i) => [i.id, i]))
  for (const n of p.nodes)
    for (const id of [n.media?.background, n.media?.portrait]) {
      if (!id) continue
      const img = byId.get(id)
      if (img) files[id] = img.src
      else if (strict) throw Error('「' + n.title + '」缺少绑定图片，请同步素材库或清除引用')
    }
  return files
}
export async function embedded(p: Project) {
  const images = referenced(p, useCatalog.getState().items, true)
  for (const [id, src] of Object.entries(images)) {
    if (src.startsWith('data:')) continue
    const response = await fetch(src)
    if (!response.ok) throw Error('图片读取失败')
    images[id] = (
      await picture(new File([await response.blob()], id, { type: 'image/webp' }), 'background')
    ).src
  }
  return images
}
export function nodeArtScript(p: Project, images: Record<string, string>) {
  if (!Object.keys(images).length) return ''
  const rows = p.nodes.filter((n) => n.media).map((n) => [n.id, n.media])
  const json = JSON.stringify([rows, images]).replaceAll('<', '\\u003c')
  return `{const [rows,files]=${json};const art=window.branchkitArt??=Object.create(null);for(const [id,media] of rows){const item=art[id]??={};for(const key of ['background','portrait'])if(files[media[key]])item[key]=files[media[key]];}}\n`
}
