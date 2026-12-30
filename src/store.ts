import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { demo, type Project } from './graph.ts'

type State = {
  projects: Project[]
  active: string
  snapping: boolean
  toggleSnap: () => void
  past: Project[]
  future: Project[]
  edit: (fn: (p: Project) => void, group?: string) => void
  switchTo: (id: string, add?: Project) => void
  travel: (undo: boolean) => void
}
const a = demo()
let lastGroup = '',
  lastEdit = 0
function replace(s: State, p: Project) {
  return s.projects.map((old) => (old.id === p.id ? p : old))
}
const storage = createJSONStorage<Pick<State, 'projects' | 'active' | 'snapping'>>(() => ({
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
      projects: [a, demo(true)],
      active: a.id,
      snapping: true,
      toggleSnap: () => set((s) => ({ snapping: !s.snapping })),
      past: [],
      future: [],
      edit: (fn, group) =>
        set((s) => {
          const current = s.projects.find((p) => p.id === s.active)!
          const p = structuredClone(current)
          fn(p)
          const merge = group && group === lastGroup && Date.now() - lastEdit < 600
          lastGroup = group ?? ''
          lastEdit = Date.now()
          return {
            projects: replace(s, p),
            past: merge ? s.past : [...s.past.slice(-49), current],
            future: [],
          }
        }),
      switchTo: (id, add) =>
        set((s) => {
          lastGroup = ''
          return { projects: add ? [add, ...s.projects] : s.projects, active: id, past: [], future: [] }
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
            past: undo ? list.slice(0, -1) : [...s.past, current],
            future: undo ? [...s.future, current] : list.slice(0, -1),
          }
        }),
    }),
    {
      name: 'branchkit.workspace.v1',
      storage,
      partialize: ({ projects, active, snapping }) => ({ projects, active, snapping }),
    },
  ),
)
