import { useRef, useLayoutEffect } from 'react'
export function useModal(finish: () => void) {
  const dialog = useRef<HTMLDialogElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      clearTimeout(timer.current)
      el.close()
    }
  }, [])
  function dismiss() {
    if (timer.current !== undefined) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish()
      return
    }
    dialog.current?.classList.add('leaving')
    timer.current = window.setTimeout(finish, 135)
  }
  return { dialog, dismiss }
}
