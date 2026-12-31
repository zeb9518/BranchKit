import { useModal } from '../shared/useModal'
import { ProjectFields, projectFromForm } from './ProjectFields'
import { useCloud } from '../settings/cloudSync'
import { SettingsButton } from '../settings/Settings'
import { Phone } from '../player/Phone'
import { useState, useRef } from 'react'
import {
  Plus,
  Trash2,
  FolderOpen,
  Download,
  Search,
  Copy,
  History,
  Upload,
  Pencil,
  Smartphone,
  X,
  FileJson,
  FileArchive,
  FileCode2,
  Check,
  ChevronLeft,
  Workflow,
} from 'lucide-react'
import { outputs, uid, type Project, width, height, validate } from '../domain/graph'
import { freeName, parseFile, toFile } from '../domain/projectFile'
import { useStudio } from '../workspace/store'
import { offline, sourceZip } from '../export/doubridge'
import { embedded, nodeArtScript } from '../assets/catalog'
import { playerFor } from '../player/extension'
import runtime from 'virtual:branchkit-canvas'
import './projects.css'

type Page = 'list' | 'trash' | 'export' | 'remove' | 'purge' | 'rename' | 'copy' | 'new'
export type LibraryPage = 'assets' | 'list' | 'preview' | 'export'

function MiniGraph({ p }: { p: Project }) {
  const nodes = p.nodes.map((n) => ({
    ...n,
    x: n.position.x,
    y: n.position.y,
    w: width(n.kind),
    h: height(n),
  }))
  const minX = Math.min(...nodes.map((n) => n.x)),
    minY = Math.min(...nodes.map((n) => n.y))
  const W = Math.max(...nodes.map((n) => n.x + n.w)) - minX,
    H = Math.max(...nodes.map((n) => n.y + n.h)) - minY
  const byId = new Map(nodes.map((n) => [n.id, n]))
  return (
    <svg aria-hidden viewBox={[minX - 30, minY - 35, W + 60, H + 70].join(' ')}>
      {nodes.flatMap((n) =>
        outputs(n).map((o, i) => {
          const b = byId.get(o.to ?? '')
          if (!b) return null
          const x = n.x + n.w,
            y = n.y + (n.h * (i + 1)) / (outputs(n).length + 1),
            mx = (x + b.x) / 2,
            ty = b.y + b.h / 2
          return (
            <path
              key={o.id}
              d={`M ${x} ${y} C ${mx} ${y} ${mx} ${ty} ${b.x} ${ty}`}
              stroke="#97afe3"
              fill="none"
              strokeWidth="6"
            />
          )
        }),
      )}
      {nodes.map((n) => (
        <g key={n.id} className={n.kind}>
          <rect
            x={n.x}
            y={n.y}
            rx="15"
            width={n.w}
            height={n.h}
            fill="#fff"
            stroke="#cbd6e9"
            strokeWidth="4"
          />
          <rect x={n.x + 14} y={n.y + 14} width="32" height="32" rx="8" fill="var(--tone)" />
          <path
            d={`M ${n.x + 62} ${n.y + 30} h ${n.w * 0.44}`}
            stroke="#bcc9dc"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  )
}
async function download(p: Project, type: 'json' | 'html' | 'zip' | 'handoff') {
  const adapter = playerFor(p)
  if (p.player && !adapter && type !== 'json') throw Error('本机缺少此项目的播放器，请导出 JSON。')
  const player = !p.player && type !== 'json' ? nodeArtScript(p, await embedded(p)) + runtime : runtime
  const payload =
    type === 'json'
      ? JSON.stringify(toFile(p), null, 2)
      : adapter
        ? await adapter.export(p, type === 'html')
        : type === 'html'
          ? offline(p, player)
          : new Uint8Array(sourceZip(p, player, type === 'handoff'))
  const url = URL.createObjectURL(
    new Blob([payload], {
      type:
        type === 'html'
          ? 'text/html;charset=utf-8'
          : 'application/' + (type === 'json' ? 'json' : 'zip'),
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download =
    p.name.replace(/[\\/:*?"<>|]/g, '_') +
    {
      json: '.branchkit.json',
      html: '.html',
      zip: '.doubridge.zip',
      handoff: '.production.zip',
    }[type]
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
export function Preview({ project, close }: { project: Project; close: () => void }) {
  const { dialog, dismiss } = useModal(close)
  const problems = validate(project)
  return (
    <dialog
      ref={dialog}
      className={'preview-dialog ' + (problems.length ? 'invalid' : '')}
      aria-label="手机预览"
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
    >
      {problems.length ? (
        <div className="hub-content">
          <h3>手机预览</h3>
          <p role="alert">
            请先修复 {problems.length} 个流程问题。{problems[0].message}
          </p>
          <button className="primary" onClick={dismiss}>
            返回
          </button>
        </div>
      ) : (
        <Phone project={project} close={dismiss} />
      )}
    </dialog>
  )
}
export function Projects({
  entry,
  online,
  close: finish,
}: {
  entry: Exclude<LibraryPage, 'preview' | 'assets'>
  online: boolean
  close: () => void
}) {
  const { projects, trash, active, switchTo, restore, purge, discard, rename, bases } = useStudio()
  const destination = useCloud((s) => s.config?.target)
  const [page, setPage] = useState<Page>(entry),
    [target, setTarget] = useState(active),
    [query, search] = useState(''),
    [error, fail] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { dialog, dismiss: close } = useModal(finish)
  const removed = page === 'trash' || page === 'purge'
  const list = removed ? trash : projects
  const project = list.find((p) => p.id === target)
  const shown = list.filter((p) =>
    (p.name + ' ' + p.genre).toLowerCase().includes(query.toLowerCase().trim()),
  )
  const browsing = page === 'list' || page === 'trash'
  const problems = project && page === 'export' ? validate(project) : []
  const [preview, setPreview] = useState<Project>()
  function go(next: Page, p?: Project) {
    if (p) setTarget(p.id)
    setPage(next)
    fail('')
    if (next === 'list' || next === 'trash') search('')
  }
  function cancel() {
    if (entry === page && active) close()
    else if (!browsing) go(removed ? 'trash' : 'list')
    else if (active) close()
    else go('list')
  }
  function open(p: Project, create = false) {
    if (create || p.id !== active) switchTo(p.id, create ? p : undefined)
    finish()
  }
  async function load(file: File) {
    try {
      if (file.size > 5 * 1024 * 1024) throw Error('项目文件超过 5 MB')
      const p = parseFile(JSON.parse((await file.text()).replace(/^\uFEFF/, '')))
      open(
        {
          ...p,
          id: uid(),
          name: freeName(useStudio.getState().projects, p.name),
        },
        true,
      )
    } catch (e) {
      fail(e instanceof SyntaxError ? '无法解析 JSON，请检查文件内容。' : (e as Error).message)
    }
  }
  async function save(type: 'json' | 'html' | 'zip' | 'handoff') {
    try {
      await download(project!, type)
      fail('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  const titles = {
    list: '全部项目',
    trash: '回收站',
    export: '导出项目',
    remove: '删除项目',
    purge: '永久删除',
    rename: '项目设置',
    copy: '复制项目',
    new: '新建项目',
  }
  return (
    <dialog
      ref={dialog}
      className={'hub ' + (browsing ? 'browse' : '') + ' ' + page}
      aria-label={titles[page]}
      onCancel={(e) => {
        e.preventDefault()
        if (e.target === e.currentTarget && !preview) cancel()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel()
      }}
    >
      {preview && <Preview project={preview} close={() => setPreview(undefined)} />}
      <div className="hub-inside" key={page}>
        <div className="hub-top">
          {!browsing && (
            <button
              className="icon"
              aria-label="返回项目列表"
              onClick={() => go(removed ? 'trash' : 'list')}
            >
              <ChevronLeft />
            </button>
          )}
          <h3>{titles[page]}</h3>
          {browsing && <small>{list.length} 个</small>}
          <div className="grow" />
          {browsing && <SettingsButton />}
          {browsing && (
            <button className="secondary" onClick={() => go(removed ? 'list' : 'trash')}>
              {removed ? <FolderOpen size={15} /> : <Trash2 size={15} />}
              {removed ? '全部项目' : '回收站 ' + trash.length}
            </button>
          )}
          {!!active && (
            <button className="icon" aria-label="关闭项目面板" onClick={close}>
              <X />
            </button>
          )}
        </div>
        {browsing && (
          <>
            <div className="hub-toolbar">
              <div className="search">
                <Search size={16} />
                <input
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="搜索项目名或题材"
                />
              </div>
              {!removed && (
                <>
                  <input
                    type="file"
                    hidden
                    ref={input}
                    accept=".json,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void load(file)
                    }}
                  />
                  <button className="secondary" onClick={() => input.current?.click()}>
                    <Upload size={15} />
                    导入项目
                  </button>
                  <button className="primary" onClick={() => go('new')}>
                    <Plus size={16} />
                    新建项目
                  </button>
                </>
              )}
            </div>
            <div className="hub-grid">
              {!shown.length && (
                <div className="hub-empty">
                  <FolderOpen size={32} />
                  <strong>{query ? '没有匹配的项目' : removed ? '回收站为空' : '还没有项目'}</strong>
                  <small>
                    {query
                      ? '换个名称或题材试试'
                      : removed
                        ? '删除的项目会保留在这里'
                        : '可以新建项目、导入 JSON 或从回收站恢复'}
                  </small>
                </div>
              )}
              {shown.map((p) => (
                <article className={'project-tile ' + (p.id === active ? 'current' : '')} key={p.id}>
                  <button
                    className="tile-main"
                    aria-current={p.id === active}
                    disabled={removed}
                    title={p.name}
                    onClick={() => open(p)}
                  >
                    <div className="tile-map">
                      <MiniGraph p={p} />
                    </div>
                    <div className="tile-line">
                      <strong>{p.name}</strong>
                      {p.id === active && (
                        <span>
                          <Check size={13} />
                          当前项目
                        </span>
                      )}
                    </div>
                    <small>
                      {p.genre || '未分类'} · {p.nodes.length} 节点 · {p.variables.length} 变量 ·{' '}
                      {p.notes?.length ?? 0} 便签
                    </small>
                  </button>
                  <div className="tile-tools">
                    {removed ? (
                      <>
                        <button
                          onClick={() => {
                            restore(p.id, destination)
                            go('list')
                          }}
                        >
                          <History />
                          恢复
                        </button>
                        <button className="danger" onClick={() => go('purge', p)}>
                          <Trash2 />
                          永久删除
                        </button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => setPreview(p)}>
                          <Smartphone />
                          预览
                        </button>
                        <button onClick={() => go('export', p)}>
                          <Download />
                          导出
                        </button>
                        <div className="grow" />
                        <button aria-label="改名" title="项目设置" onClick={() => go('rename', p)}>
                          <Pencil />
                        </button>
                        <button aria-label="复制" title="复制项目" onClick={() => go('copy', p)}>
                          <Copy />
                        </button>
                        <button aria-label="删除" title="删除项目" onClick={() => go('remove', p)}>
                          <Trash2 />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <div className="hub-status">
              <Workflow size={15} />
              {online ? '本地 MCP 通道可用 · 自动接收 Agent 项目' : '当前浏览器 · 本地保存'}
              <span>{removed ? '回收站仍占用本地空间' : '项目 JSON 可用于备份和继续编辑'}</span>
            </div>
          </>
        )}
        {(page === 'copy' || page === 'rename' || page === 'new') && (
          <form
            className="hub-content"
            onSubmit={(e) => {
              e.preventDefault()
              const result = projectFromForm(new FormData(e.currentTarget), page, project)
              if (!result) return fail('请填写未使用的项目名称')
              if (page === 'rename') {
                rename(result.id, result.name, result.genre)
                go('list')
              } else open(result, true)
            }}
          >
            <ProjectFields project={page === 'new' ? undefined : project} copy={page === 'copy'} />
            <div className="hub-actions">
              <button type="button" className="secondary" onClick={cancel}>
                取消
              </button>
              <button className="primary">{page === 'rename' ? '保存' : '创建项目'}</button>
            </div>
          </form>
        )}
        {project && (page === 'remove' || page === 'purge') && (
          <div className="hub-content">
            <strong>
              {removed ? '永久删除' : '移入回收站'}「{project.name}」？
            </strong>
            <p>
              {removed
                ? '项目、节点和便签将从此浏览器永久移除，此操作无法撤销。'
                : '项目和便签将一起移入回收站，你可以随时恢复。'}
            </p>
            {destination && bases[destination]?.[target] && (
              <p>
                {removed
                  ? '下次同步将删除当前云端的项目文件和历史快照，其他设备同步后也会移除该项目。共享素材会保留。'
                  : '下次同步后，其他设备也会将此项目移入回收站。恢复操作同样会同步。'}
              </p>
            )}
            <div className="hub-actions">
              <button className="secondary" onClick={cancel}>
                取消
              </button>
              <button
                className="primary destructive"
                onClick={() => {
                  if (removed) purge(target, destination)
                  else discard(target, destination)
                  go(removed ? 'trash' : 'list')
                }}
              >
                {removed ? '确认永久删除' : '移入回收站'}
              </button>
            </div>
          </div>
        )}
        {project && page === 'export' && (
          <div className="hub-content">
            <strong>{project.name}</strong>
            <button className="format" onClick={() => save('json')}>
              <FileJson />
              <span>
                项目 JSON<small>保留节点、布局、变量和便签，支持再次导入</small>
              </span>
              <Download />
            </button>
            <button className="format" disabled={!!problems.length} onClick={() => save('html')}>
              <FileCode2 />
              <span>
                互动网页 HTML<small>单文件离线试玩，支持自动推进</small>
              </span>
              <Download />
            </button>
            <button className="format" disabled={!!problems.length} onClick={() => save('handoff')}>
              <FileArchive />
              <span>
                剧本与素材交接包
                <small>
                  {project.player
                    ? '对白、立绘、场景、可编辑项目与离线播放器'
                    : '剧本、素材生成清单、预览与小站源工程'}
                </small>
              </span>
              <Download />
            </button>
            {!project.player && (
              <button className="format" disabled={!!problems.length} onClick={() => save('zip')}>
                <FileArchive />
                <span>
                  抖音小站源工程 ZIP
                  <small>竖屏 Canvas，待官方 CLI 校验打包</small>
                </span>
                <Download />
              </button>
            )}
            {problems.length > 0 ? (
              <p role="alert">有 {problems.length} 个流程问题，请修复后再导出互动作品。</p>
            ) : (
              <p>
                互动作品不包含编辑便签。
                {!project.player && (
                  <a
                    href="https://creator.douyin.com/doubridge/portal/guide"
                    target="_blank"
                    rel="noreferrer"
                  >
                    抖音小站创作指引 ↗
                  </a>
                )}
              </p>
            )}
          </div>
        )}
        {error && (
          <p className="hub-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}
