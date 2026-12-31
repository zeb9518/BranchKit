import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  BookImage,
  Download,
  FolderPlus,
  Upload,
  X,
  Link2,
  Check,
  Search,
  ImagePlus,
  UserRoundPlus,
  ChevronLeft,
} from 'lucide-react'
import { useModal } from '../shared/useModal'
import { useCloud } from '../settings/cloudSync'
import { useStudio } from '../workspace/store'
import type { Block, Project } from '../domain/graph'
import {
  available,
  baseLibrary,
  bound,
  builtIn,
  importLibrary,
  picture,
  saveCatalog,
  useCatalog,
  uses,
  type Picture,
} from './catalog'
import './assets.css'

const names = { background: '场景', portrait: '人物', atlas: '图集' }
function SyncStatus() {
  const { config, syncState, auto, last } = useCloud()
  const pending = useCatalog((s) => s.meta.pending)
  if (syncState === 'loading') return '正在读取云存储配置…'
  if (!config) return '素材已保存在本机。连接云存储后，自定义素材库会随项目同步。'
  if (config.paused) return '云存储已断开，素材暂存本机。'
  if (syncState === 'syncing') return '正在同步项目和素材库…'
  if (syncState === 'failed') return '同步失败，本地素材已保留。请在系统设置中重试。'
  if (pending)
    return auto
      ? '素材有修改，将在停止编辑 1 分钟后同步。'
      : '素材有修改。请在系统设置中点「立即同步」。'
  return last
    ? '项目和素材库上次同步于 ' + last
    : '请在系统设置中点「立即同步」，同步项目和自定义素材库。'
}

export function AssetLibrary({ close, node }: { close: () => void; node?: Block }) {
  const { dialog, dismiss } = useModal(close)
  const { items, ready, error } = useCatalog()
  const { active, projects, trash, linkLibrary, edit } = useStudio()
  const p = projects.find((q) => q.id === active)
  const [key, pick] = useState(items.find((c) => p && bound(p, c.id))?.id ?? items[0]?.id)
  const lib = items.find((c) => c.id === key) ?? items[0] ?? { id: '', name: '', images: [] }
  const builtin = lib === builtIn
  const [mode, show] = useState<'browse' | 'bind' | 'new' | 'rename'>('browse')
  const [name, rename] = useState('')
  const [search, filter] = useState('')
  const [kind, category] = useState<Picture['kind'] | 'all'>('all')
  const [detail, preview] = useState<Picture>()
  const [message, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const importing = useRef<'background' | 'portrait' | 'library'>('library')
  const attached = projects.filter((q) => bound(q, lib.id))
  const canApply = p && bound(p, lib.id) && node
  const results = lib.images.filter(
    (img) =>
      (kind === 'all' || img.kind === kind) &&
      img.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  function choose(id: string) {
    pick(id)
    show('browse')
    preview(undefined)
    filter('')
    category('all')
    fail('')
  }
  function cancel() {
    if (detail) preview(undefined)
    else if (mode !== 'browse') show('browse')
    else dismiss()
  }
  async function task(fn: () => Promise<void>) {
    fail('')
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      fail(e instanceof SyntaxError ? '素材库备份格式不正确' : (e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function add(type: typeof importing.current) {
    importing.current = type
    const field = input.current!
    field.accept = type === 'library' ? '.json,application/json' : 'image/png,image/jpeg,image/webp'
    field.multiple = type !== 'library'
    field.click()
  }
  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(lib)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.download = lib.name + '.branchkit-assets.json'
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  function apply(img: Picture) {
    if (!canApply || img.kind === 'atlas') return
    edit((q) => {
      const n = q.nodes.find((n) => n.id === node!.id)!
      const media = (n.media ??= {})
      if (img.kind === 'portrait') {
        media.portrait = img.id
        media.character = img.name
        if (!n.speaker || n.speaker === '旁白') n.speaker = img.name
      } else if (q.player && img.id.startsWith('bg-')) {
        n.visual = img.id.slice(3)
        delete media.background
      } else media.background = img.id
    })
    dismiss()
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="art-hub"
      aria-label="素材库"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel()
      }}
    >
      <div className="art-shell">
        <div className="art-top">
          {detail || mode !== 'browse' ? (
            <button className="icon" aria-label="返回素材库" onClick={cancel}>
              <ChevronLeft size={18} />
            </button>
          ) : (
            <BookImage size={19} />
          )}
          <h3>{node ? '选择节点素材' : '素材库'}</h3>
          <div className="grow" />
          <button className="secondary" disabled={busy} onClick={() => add('library')}>
            <Upload size={14} />
            恢复备份
          </button>
          <button className="icon" aria-label="关闭素材库" onClick={dismiss}>
            <X size={18} />
          </button>
          <input
            hidden
            ref={input}
            type="file"
            aria-label="导入素材文件"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              const type = importing.current
              if (files.length)
                void task(async () => {
                  if (type === 'library') return choose(await importLibrary(files[0]))
                  const images = await Promise.all(files.map((f) => picture(f, type)))
                  await saveCatalog({ ...lib, images: [...lib.images, ...images] }, lib)
                  choose(lib.id)
                  category(type)
                })
            }}
          />
        </div>
        <div className="art-layout">
          <div className="art-shelf">
            <button
              disabled={busy}
              onClick={() => {
                rename('')
                show('new')
                preview(undefined)
                fail('')
              }}
            >
              <FolderPlus size={16} />
              新建素材库
            </button>
            {items.map((c) => (
              <button
                key={c.id}
                disabled={busy}
                aria-pressed={key === c.id && mode !== 'new'}
                onClick={() => choose(c.id)}
              >
                <span>
                  {c.name}
                  <small>
                    {c.images.length} 张{c === builtIn ? ' · 内置' : ''}
                  </small>
                </span>
                {p && bound(p, c.id) && <Link2 size={15} aria-label="已绑定" />}
              </button>
            ))}
          </div>
          <div className="art-main">
            {(error || message) && <p role="alert">{message || error}</p>}
            {!ready ? (
              <p>正在读取素材…</p>
            ) : mode === 'new' || mode === 'rename' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (
                    !name.trim() ||
                    items.some((c) => c.name === name.trim() && (mode === 'new' || c.id !== lib.id))
                  )
                    return fail('请填写未使用的素材库名称')
                  void task(async () => {
                    const next =
                      mode === 'new'
                        ? { id: crypto.randomUUID(), name: name.trim(), images: [] }
                        : { ...lib, name: name.trim() }
                    await saveCatalog(next, mode === 'new' ? undefined : lib)
                    choose(next.id)
                    show('bind')
                  })
                }}
              >
                <h3>{mode === 'new' ? '新建素材库' : '修改名称'}</h3>
                <p>多个项目可以共用同一素材库。连接云存储后，图片和绑定关系会随项目一起同步。</p>
                <input
                  aria-label="素材库名称"
                  placeholder="素材库名称"
                  maxLength={40}
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button className="primary" disabled={busy}>
                  {mode === 'new' ? '创建并选择项目' : '保存名称'}
                </button>
              </form>
            ) : !lib.id ? (
              <p>还没有素材库。新建素材库或恢复备份，即可绑定项目、导入图片。</p>
            ) : mode === 'bind' ? (
              <>
                <h3>{lib.name} · 绑定项目</h3>
                <p>可以同时绑定多个项目。解除绑定前，请先替换使用中的图片。</p>
                {projects.map((q) => {
                  const linked = bound(q, lib.id)
                  const fixed = builtin && baseLibrary(q)
                  const used = lib.images.filter((img) => uses(q, img.id)).length
                  return (
                    <div className="binding-row" key={q.id}>
                      <span>
                        {q.name}
                        <small>
                          {q.id === active ? '当前项目 · ' : ''}
                          {fixed ? '内置素材' : used + ' 张使用中'}
                        </small>
                      </span>
                      <button
                        className={linked ? 'secondary' : 'primary'}
                        disabled={fixed || !!used}
                        aria-label={(linked ? '解除绑定 ' : '绑定 ') + q.name}
                        onClick={() => linkLibrary(q.id, lib.id, !linked)}
                      >
                        {linked && <Check size={14} />}
                        {linked ? (fixed || used ? '已绑定' : '解除绑定') : '绑定'}
                      </button>
                    </div>
                  )
                })}
                <button className="primary" onClick={() => show('browse')}>
                  完成
                </button>
              </>
            ) : detail ? (
              <div className="art-detail">
                <img src={detail.src} alt={detail.name} />
                <h4>
                  {detail.name} · {names[detail.kind]}
                </h4>
                {attached
                  .filter((q) => uses(q, detail.id))
                  .map((q) => (
                    <p key={q.id}>
                      {q.name} ·{' '}
                      {q.nodes
                        .filter(
                          (n) => n.media?.background === detail.id || n.media?.portrait === detail.id,
                        )
                        .map((n) => n.title)
                        .join('、')}
                    </p>
                  ))}
                {canApply && detail.kind !== 'atlas' && (
                  <button className="primary" onClick={() => apply(detail)}>
                    应用到当前节点
                  </button>
                )}
                {detail.kind === 'atlas' && <p>可在项目的「素材图集」中逐句选择人物姿态。</p>}
                {!builtin && (
                  <button
                    className="secondary"
                    disabled={busy || [...projects, ...trash].some((q) => uses(q, detail.id))}
                    onClick={() => {
                      if (
                        confirm(
                          '从素材库中移除「' + detail.name + '」？同步后其他设备也会移除未使用的图片。',
                        )
                      )
                        void task(async () => {
                          await saveCatalog(
                            { ...lib, images: lib.images.filter((i) => i.id !== detail.id) },
                            lib,
                          )
                          preview(undefined)
                        })
                    }}
                  >
                    移除未使用图片
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="art-bar">
                  <h3>{lib.name}</h3>
                  {!builtin && (
                    <button
                      onClick={() => {
                        rename(lib.name)
                        show('rename')
                      }}
                    >
                      改名
                    </button>
                  )}
                  <div className="grow" />
                  {!builtin && (
                    <button className="secondary" onClick={backup}>
                      <Download size={14} />
                      备份
                    </button>
                  )}
                  <button className="secondary" onClick={() => show('bind')}>
                    <Link2 size={14} />
                    绑定项目 · {attached.length}
                  </button>
                </div>
                <p>
                  {node
                    ? canApply
                      ? '点图片应用到「' + node.title + '」。人物按名称匹配说话人。'
                      : '请先绑定当前项目，再使用这套素材。'
                    : attached.length
                      ? '已绑定 ' + attached.map((q) => q.name).join('、')
                      : '尚未绑定项目'}
                </p>
                {!builtin && (
                  <div className="art-bar">
                    <button className="secondary" disabled={busy} onClick={() => add('background')}>
                      <ImagePlus size={15} />
                      导入场景
                    </button>
                    <button className="secondary" disabled={busy} onClick={() => add('portrait')}>
                      <UserRoundPlus size={15} />
                      导入人物
                    </button>
                  </div>
                )}
                <div className="art-bar art-filter">
                  {(['all', 'background', 'portrait', 'atlas'] as const).map((k) =>
                    k === 'atlas' && !builtin ? null : (
                      <button key={k} aria-pressed={k === kind} onClick={() => category(k)}>
                        {k === 'all' ? '全部' : names[k]}
                      </button>
                    ),
                  )}
                  <div className="search">
                    <Search size={14} />
                    <input
                      placeholder="搜索素材"
                      value={search}
                      onChange={(e) => filter(e.target.value)}
                    />
                  </div>
                </div>
                <div className="art-grid">
                  {results.map((img) => (
                    <button
                      key={img.id}
                      onClick={() => (canApply && img.kind !== 'atlas' ? apply(img) : preview(img))}
                    >
                      <img loading="lazy" className={img.kind} alt="" src={img.src} />
                      <span>{img.name}</span>
                    </button>
                  ))}
                </div>
                {!results.length && (
                  <p>
                    {lib.images.length
                      ? '没有匹配的素材'
                      : '导入 PNG、JPEG 或 WebP 图片。人物文件名用角色名，可一次选择多张。'}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        <small className="art-footer">{busy ? '正在入库…' : <SyncStatus />}</small>
      </div>
    </dialog>,
    document.body,
  )
}
export function NodeMedia({
  p,
  n,
  change,
}: {
  p: Project
  n: Block
  change: (value: Block['media']) => void
}) {
  const [open, show] = useState(false)
  const items = useCatalog((s) => s.items)
  const imgs = available(p, items)
  return (
    <div className="node-media">
      <button className="secondary" onClick={() => show(true)}>
        <BookImage size={15} />
        从素材库选择
      </button>
      {(['background', 'portrait'] as const).map((kind) => {
        const id = n.media?.[kind]
        if (!id) return null
        const image = imgs.find((i) => i.id === id)
        return (
          <div key={id}>
            {image && <img alt="" src={image.src} />}
            <span>{image?.name ?? '本机缺少图片，请同步素材库'}</span>
            <button
              className="icon"
              aria-label={'清除' + names[kind] + '素材'}
              onClick={() => {
                const media = { ...n.media }
                delete media[kind]
                if (kind === 'portrait') delete media.character
                change(Object.keys(media).length ? media : undefined)
              }}
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
      {p.player && n.media?.portrait && (
        <label>
          立绘对应的说话人
          <input
            maxLength={40}
            value={n.media.character ?? ''}
            onChange={(e) => change({ ...n.media, character: e.target.value })}
          />
        </label>
      )}
      {open && <AssetLibrary close={() => show(false)} node={n} />}
    </div>
  )
}
