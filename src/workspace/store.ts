import { freeName } from '../domain/projectFile.ts'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { example, type Project } from '../domain/graph.ts'

type ProjectAction = 'trash' | 'purge' | 'restore'
type State = {
  cloudChanges: Record<string, Record<string, { action: ProjectAction; at: number }>>
  revision: number
  pendingEdits: Record<string, number>
  bases: Record<string, Record<string, { origin: string; rev: string; digest: string }>>
  projects: Project[]
  trash: Project[]
  discard: (id: string, target?: string) => void
  restore: (id: string, target?: string) => void
  purge: (id: string, target?: string) => void
  rename: (id: string, name: string, genre: string) => void
  linkLibrary: (project: string, library: string, bind: boolean) => void
  receive: (projects: Project[]) => void
  active: string
  snapping: boolean
  toggleSnap: () => void
  past: Project[]
  future: Project[]
  edit: (fn: (p: Project) => void, group?: string) => void
  switchTo: (id: string, add?: Project) => void
  travel: (undo: boolean) => void
}
const a = example()
let lastGroup = '',
  lastEdit = 0
function pending(s: State, id: string) {
  return { ...s.pendingEdits, [id]: Date.now() }
}
// Queue only explicit actions for the selected cloud destination. A later
// local action cancels a contradictory queued action after switching buckets.
function queue(s: State, id: string, target: string | undefined, action: ProjectAction) {
  const cloudChanges = { ...s.cloudChanges }
  for (const [key, edits] of Object.entries(cloudChanges)) {
    if (!edits[id]) continue
    const rest = { ...edits }
    delete rest[id]
    if (Object.keys(rest).length) cloudChanges[key] = rest
    else delete cloudChanges[key]
  }
  if (target && s.bases[target]?.[id])
    cloudChanges[target] = { ...cloudChanges[target], [id]: { action, at: Date.now() } }
  return cloudChanges
}
function replace(s: State, p: Project) {
  return s.projects.map((old) => (old.id === p.id ? p : old))
}
const storage = createJSONStorage<
  Pick<State, 'cloudChanges' | 'projects' | 'pendingEdits' | 'bases' | 'trash' | 'active' | 'snapping'>
>(() => ({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value)
      window.dispatchEvent(new Event('saved'))
    } catch {
      window.dispatchEvent(new Event('save-error'))
    }
  },
  removeItem: (key) => localStorage.removeItem(key),
}))
export const useStudio = create<State>()(
  persist(
    (set) => ({
      revision: 0,
      cloudChanges: {},
      pendingEdits: {},
      bases: {},
      projects: [a, example(true)],
      active: a.id,
      trash: [],
      discard: (id, target) =>
        set((s) => {
          const p = s.projects.find((q) => q.id === id)
          if (!p) return s
          const projects = s.projects.filter((q) => q.id !== id)
          const pendingEdits = { ...s.pendingEdits }
          delete pendingEdits[id]
          lastGroup = ''
          return {
            projects,
            pendingEdits,
            cloudChanges: queue(s, id, target, 'trash'),
            trash: [p, ...s.trash],
            ...(id === s.active ? { active: projects[0]?.id ?? '', past: [], future: [] } : {}),
          }
        }),
      purge: (id, target) =>
        set((s) =>
          s.trash.some((q) => q.id === id)
            ? {
                cloudChanges: queue(s, id, target, 'purge'),
                trash: s.trash.filter((q) => q.id !== id),
              }
            : s,
        ),
      restore: (id, target) =>
        set((s) => {
          const p = s.trash.find((q) => q.id === id)
          if (!p) return s
          return {
            pendingEdits: pending(s, id),
            cloudChanges: queue(s, id, target, 'restore'),
            projects: [{ ...p, name: freeName(s.projects, p.name) }, ...s.projects],
            trash: s.trash.filter((q) => q.id !== id),
            active: s.active || id,
          }
        }),
      rename: (id, name, genre) =>
        set((s) => {
          const old = s.projects.find((p) => p.id === id)
          if (!old || (old.name === name && old.genre === genre)) return s
          const rename = (q: Project) => (q.id === id ? { ...q, name, genre } : q)
          return {
            projects: s.projects.map(rename),
            pendingEdits: pending(s, id),
            past: s.past.map(rename),
            future: s.future.map(rename),
          }
        }),
      linkLibrary: (id, library, bind) =>
        set((s) => {
          const link = (p: Project) => ({
            ...p,
            libraries: bind
              ? [...new Set([...(p.libraries ?? []), library])]
              : (p.libraries ?? []).filter((k) => k !== library),
          })
          const p = s.projects.find((q) => q.id === id)
          if (!p) return s
          return {
            projects: replace(s, link(p)),
            pendingEdits: pending(s, id),
            ...(s.active === id ? { past: s.past.map(link), future: s.future.map(link) } : {}),
          }
        }),
      receive: (incoming) =>
        set((s) => {
          const projects = [...s.projects]
          const pendingEdits = { ...s.pendingEdits }
          for (const p of incoming) {
            if ([...projects, ...s.trash].some((q) => q.id === p.id)) continue
            pendingEdits[p.id] = Date.now()
            projects.unshift({ ...p, name: freeName(projects, p.name) })
          }
          if (projects.length === s.projects.length) return s
          return {
            projects,
            pendingEdits,
            active: s.active || projects[0]?.id || '',
          }
        }),
      snapping: true,
      toggleSnap: () => set((s) => ({ snapping: !s.snapping })),
      past: [],
      future: [],
      edit: (fn, group) =>
        set((s) => {
          const current = s.projects.find((p) => p.id === s.active)!
          const p = structuredClone(current)
          fn(p)
          if (JSON.stringify(p) === JSON.stringify(current)) return s
          const merge = group && group === lastGroup && Date.now() - lastEdit < 600
          lastGroup = group ?? ''
          lastEdit = Date.now()
          return {
            projects: replace(s, p),
            pendingEdits: pending(s, p.id),
            past: merge ? s.past : [...s.past.slice(-49), current],
            future: [],
          }
        }),
      switchTo: (id, add) =>
        set((s) => {
          lastGroup = ''
          return {
            pendingEdits: add ? pending(s, add.id) : s.pendingEdits,
            projects: add ? [add, ...s.projects] : s.projects,
            active: id,
            past: [],
            future: [],
          }
        }),
      travel: (undo) =>
        set((s) => {
          lastGroup = ''
          const list = undo ? s.past : s.future,
            p = list.at(-1)
          if (!p) return s
          const current = s.projects.find((n) => n.id === s.active)!
          return {
            projects: replace(s, p),
            pendingEdits: pending(s, p.id),
            past: undo ? list.slice(0, -1) : [...s.past, current],
            future: undo ? [...s.future, current] : list.slice(0, -1),
          }
        }),
    }),
    {
      name: 'branchkit.workspace.v1',
      storage,
      partialize: ({ cloudChanges, projects, trash, active, snapping, bases, pendingEdits }) => ({
        cloudChanges,
        pendingEdits,
        projects,
        trash,
        active,
        snapping,
        bases,
      }),
    },
  ),
)
