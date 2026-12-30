import { useEffect, useState } from 'react'
import { projectSchema } from '../domain/projectFile'
import { useStudio } from './store'

export function useBridge() {
  const [online, status] = useState(false)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    try {
      if (!localStorage.getItem('branchkit.workspace.v1')) useStudio.setState({})
    } catch {
      return
    }
    let timer: number,
      disposed = false,
      busy = false
    let previous: ReturnType<typeof useStudio.getState>['projects'] | undefined
    function schedule(ms: number) {
      clearTimeout(timer)
      if (!disposed) timer = window.setTimeout(sync, ms)
    }
    async function sync() {
      if (busy || disposed) return
      busy = true
      const state = useStudio.getState()
      try {
        const projects = state.projects
        // Acknowledge received projects only after localStorage has accepted them.
        const stored = localStorage.getItem('branchkit.workspace.v1')
        const persisted = stored ? JSON.parse(stored).state.projects : undefined
        if ((persisted || previous) && JSON.stringify(persisted) !== JSON.stringify(projects)) {
          status(false)
          return
        }
        const response = await fetch('/__branchkit/local', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(previous === projects ? {} : { projects }),
        })
        if (!response.ok) throw Error()
        const pending = projectSchema.array().parse(await response.json())
        if (disposed) return
        previous = projects
        status(true)
        if (pending.length) state.receive(pending)
      } catch {
        if (!disposed) status(false)
      } finally {
        busy = false
        schedule(state.projects !== useStudio.getState().projects ? 400 : 3000)
      }
    }
    const unsubscribe = useStudio.subscribe((s, o) => {
      if (o.projects !== s.projects) schedule(400)
    })
    schedule(100)
    return () => {
      disposed = true
      clearTimeout(timer)
      unsubscribe()
    }
  }, [])
  return online
}
