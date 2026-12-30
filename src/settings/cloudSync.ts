import { useEffect } from 'react'
import { create } from 'zustand'
import { projectSchema } from '../domain/projectFile'
import { useStudio } from '../workspace/store'
import type { synchronize } from '../../server/revisions'
type Result = Awaited<ReturnType<typeof synchronize>>
const defaults = {
  provider: 'cos',
  region: '',
  bucket: '',
  prefix: 'branchkit',
  remember: false,
}
type Config = typeof defaults & { target: string; paused: boolean }
type Response = Result & {
  canRemember?: boolean
  loadError?: string
  config?: Config | null
  error?: string
  count?: number
}
type CloudState = {
  canRemember: boolean
  opened: boolean
  config?: Config | null
  auto: boolean
  busy: boolean
  syncState: 'loading' | 'idle' | 'syncing' | 'failed'
  message: string
  error: string
  last: string
}
const useCloud = create<CloudState>(() => ({
  opened: false,
  canRemember: false,
  auto: false,
  busy: false,
  syncState: import.meta.env.DEV ? 'loading' : 'idle',
  message: '',
  error: '',
  last: '',
}))
const patch = useCloud.setState
export function settings() {
  patch({ opened: true })
}
async function call(action: string, options: Record<string, unknown> = {}): Promise<Response> {
  const response = await fetch('/__branchkit/cloud', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...options }),
  })
  if (!response.ok) throw Error('本机同步服务不可用，请在开发服务器中打开编辑器。')
  const result = await response.json()
  if (result.error) throw Error(result.error)
  return result
}
function configure(config: Config | null | undefined) {
  patch({
    config,
    syncState: 'idle',
    auto: !!config && !config.paused && localStorage.getItem('branchkit.auto') === config.target,
    last: config ? (localStorage.getItem('branchkit.last.' + config.target) ?? '') : '',
  })
}
function autoSync(enabled: boolean) {
  localStorage.setItem('branchkit.auto', enabled ? useCloud.getState().config!.target : '')
  patch({ auto: enabled })
}
async function run(work: () => Promise<string>, syncing = false) {
  if (useCloud.getState().busy) return
  patch({
    busy: true,
    error: '',
    message: '',
    ...(syncing ? { syncState: 'syncing' } : {}),
  })
  try {
    patch({ message: await work(), ...(syncing ? { syncState: 'idle' } : {}) })
  } catch (e) {
    patch({
      ...(syncing ? { syncState: 'failed' } : {}),
      error: e instanceof TypeError ? '无法连接本机服务，请检查开发服务器。' : (e as Error).message,
    })
  } finally {
    patch({ busy: false })
  }
}
// One automatic attempt per edit batch. Failed requests wait for a new edit,
// a network recovery, or an explicit retry instead of polling the bucket.
let attempted: ReturnType<typeof useStudio.getState>['pendingEdits'] | undefined
function sync() {
  const c = useCloud.getState().config
  if (!c || c.paused) return
  return run(async () => {
    const state = useStudio.getState()
    attempted = state.pendingEdits
    const saved = localStorage.getItem('branchkit.workspace.v1')
    if (!saved || JSON.stringify(JSON.parse(saved).state.projects) !== JSON.stringify(state.projects))
      throw Error('本地项目有未保存的更改或其他标签页已修改项目，请确认后再同步。')
    const payload = {
      projects: state.projects,
      skip: state.trash.map((p) => p.id),
      base: state.bases[c.target] ?? {},
    }
    const r = await call('sync', { binding: c.target, payload })
    const now = useStudio.getState()
    if (
      now.projects !== state.projects ||
      now.trash !== state.trash ||
      localStorage.getItem('branchkit.workspace.v1') !== saved
    )
      throw Error('同步时发生了编辑，已保留本地更改，请再次同步。')
    const incoming = projectSchema.array().parse(r.projects)
    const changed = r.downloaded > 0
    const projects = changed ? incoming : state.projects
    const active = now.active || projects[0]?.id || ''
    const modified =
      changed &&
      JSON.stringify(now.projects.find((p) => p.id === active)) !==
        JSON.stringify(projects.find((p) => p.id === active))
    const bases = { ...now.bases, [c.target]: r.base }
    if (
      changed ||
      Object.keys(now.pendingEdits).length ||
      JSON.stringify(bases) !== JSON.stringify(now.bases)
    ) {
      let failed = false
      const fail = () => {
        failed = true
      }
      window.addEventListener('save-error', fail)
      try {
        useStudio.setState({
          projects,
          active,
          bases,
          pendingEdits: {},
          ...(modified ? { past: [], future: [], revision: now.revision + 1 } : {}),
        })
      } finally {
        window.removeEventListener('save-error', fail)
      }
      if (failed) {
        useStudio.setState(now)
        throw Error('本地空间不足，已保留原项目，请先备份并释放空间。')
      }
    }
    const last = new Date().toLocaleString('zh-CN', { hour12: false })
    localStorage.setItem('branchkit.last.' + c.target, last)
    patch({ last })
    return (
      '已上传 ' +
      r.uploaded +
      ' 个，已下载 ' +
      r.downloaded +
      ' 个' +
      (r.conflicts ? '，保留 ' + r.conflicts + ' 个冲突副本' : '')
    )
  }, true)
}
export function usePreferences() {
  const { auto, opened, busy } = useCloud()
  const edits = useStudio((s) => s.pendingEdits)
  useEffect(() => {
    if (import.meta.env.DEV)
      void call('status')
        .then((r) => {
          configure(r.config)
          patch({ canRemember: !!r.canRemember, error: r.loadError ?? '' })
        })
        .catch(() => configure(undefined))
  }, [])
  useEffect(() => {
    if (!auto || busy) return
    const timestamps = Object.values(edits)
    if (!timestamps.length) return
    const due = Math.max(...timestamps) + 60000
    let timer: number | undefined
    function schedule() {
      window.clearTimeout(timer)
      timer = window.setTimeout(
        () => {
          if (
            !navigator.onLine ||
            useStudio.getState().pendingEdits !== edits ||
            !useCloud.getState().auto
          )
            return
          void sync()
        },
        Math.max(0, due - Date.now()),
      )
    }
    if (attempted !== edits) schedule()
    window.addEventListener('online', schedule)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', schedule)
    }
  }, [auto, busy, edits])
  return opened
}

export { defaults, patch, useCloud, autoSync, call, configure, run, sync }
