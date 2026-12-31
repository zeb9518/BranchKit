import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, Unplug } from 'lucide-react'
export type Option = {
  value: string
  label: string
  icon?: ReactNode
  hint?: string
  title?: string
  lines?: string[]
}

export function Select({
  label,
  value,
  options,
  change,
  search,
  normalizeSearch,
  footer,
  clear,
  placeholder = '请选择',
}: {
  label: string
  value?: string
  options: Option[]
  change: (id: string) => void
  search?: string
  normalizeSearch?: (text: string) => string
  footer?: (query: string, close: () => void) => ReactNode
  clear?: () => void
  placeholder?: string
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null),
    pop = useRef<HTMLDivElement>(null)
  const [rect, open] = useState<DOMRect>()
  const [query, filter] = useState('')
  const [cursor, set] = useState(0)
  const current = options.find((o) => o.value === value)
  const normalize = (text: string) => (normalizeSearch?.(text) ?? text).toLowerCase()
  const term = normalize(query.trim())
  const matches = (line: string) => normalize(line).includes(term)
  const visible = !rect
    ? []
    : options.filter(
        (o) => !term || matches([o.label, o.hint, o.value].join(' ')) || o.lines?.some(matches),
      )
  if (normalizeSearch && term) {
    const exact = visible.findIndex((o) => normalize(o.label) === term)
    if (exact > 0) visible.unshift(...visible.splice(exact, 1))
  }
  function show() {
    filter('')
    set(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    )
    open(trigger.current!.getBoundingClientRect())
  }
  function close() {
    open(undefined)
    trigger.current?.focus({ preventScroll: true })
  }
  function pick(o: Option) {
    change(o.value)
    close()
  }
  useEffect(() => {
    if (!rect) return
    const list = pop.current!
    const outside = (e: Event) => {
      if (list.contains(e.target as Node) || trigger.current?.contains(e.target as Node)) return
      // A pending scroll event may arrive after the trigger was already measured.
      if (e.type === 'scroll') {
        const current = trigger.current?.getBoundingClientRect()
        if (current?.top === rect.top && current.left === rect.left) return
      }
      open(undefined)
    }
    const resize = () => open(undefined)
    list.querySelector<HTMLElement>('input,[role=listbox]')?.focus({ preventScroll: true })
    list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', resize)
    }
  }, [rect])
  const above = rect && innerHeight - rect.bottom < 300 && rect.top > innerHeight / 2
  const width =
    rect &&
    Math.min(
      innerWidth - 16,
      Math.max(rect.width, options[0]?.lines ? 366 : footer ? 304 : search ? 248 : 168),
    )
  const active = visible[cursor] ? id + '-' + cursor : undefined
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        title={footer ? current?.label : undefined}
        aria-haspopup="listbox"
        aria-controls={rect ? id : undefined}
        aria-expanded={!!rect}
        className={'target-btn ' + (!current ? 'unset' : '')}
        onClick={() => (rect ? close() : show())}
        onKeyDown={(e) => {
          if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            e.stopPropagation()
            show()
          }
        }}
      >
        {current?.icon}
        <span>{current?.label ?? placeholder}</span>
        {current?.hint && !current.icon && <small>{current.hint}</small>}
        <ChevronDown size={14} />
      </button>
      {rect &&
        createPortal(
          <div
            ref={pop}
            className="target-pop"
            style={{
              width,
              left: Math.max(8, Math.min(innerWidth - width! - 8, rect.left)),
              ...(above ? { bottom: innerHeight - rect.top + 5 } : { top: rect.bottom + 5 }),
              maxHeight: Math.min(330, (above ? rect.top : innerHeight - rect.bottom) - 12),
            }}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') {
                e.preventDefault()
                close()
              }
              if (footer && (e.key === 'Tab' || (e.target as HTMLElement).closest('form'))) return
              if (e.key === 'Tab') {
                open(undefined)
                trigger.current?.focus()
                return
              }
              if (e.key === 'Enter' || (!search && e.key === ' ')) {
                e.preventDefault()
                if (visible[cursor]) pick(visible[cursor])
                else if (footer) pop.current?.querySelector('form')?.requestSubmit()
              }
              if (['ArrowUp', 'ArrowDown'].includes(e.key) && visible.length) {
                e.preventDefault()
                const next = (cursor + (e.key === 'ArrowUp' ? -1 : 1) + visible.length) % visible.length
                set(next)
                pop.current
                  ?.querySelectorAll('[role=option]')
                  [next]?.scrollIntoView({ block: 'nearest' })
              }
            }}
          >
            {search && (
              <div className="search">
                <Search size={15} />
                <input
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={id}
                  aria-activedescendant={active}
                  aria-label={search}
                  placeholder={search}
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value)
                    set(0)
                  }}
                />
              </div>
            )}
            <div
              className="targets"
              role="listbox"
              aria-label={label}
              id={id}
              tabIndex={-1}
              aria-activedescendant={active}
            >
              {visible.map((o, i) => (
                <button
                  type="button"
                  tabIndex={-1}
                  key={o.value}
                  role="option"
                  id={id + '-' + i}
                  aria-selected={o === current}
                  title={o.title ?? o.label}
                  onMouseMove={() => set(i)}
                  className={i === cursor ? 'hovered' : ''}
                  onClick={() => pick(o)}
                >
                  {o.lines ? (
                    <span className="target-summary">
                      <span>
                        {o.label}
                        {o.hint && <small>{o.hint}</small>}
                      </span>
                      <small>{o.lines.find(matches) ?? o.lines[0]}</small>
                    </span>
                  ) : (
                    <>
                      {o.icon}
                      <span>{o.label}</span>
                      {o.hint && <small>{o.hint}</small>}
                    </>
                  )}
                  {current === o && <Check size={15} />}
                </button>
              ))}
              {!visible.length && !footer && <p>没有匹配项</p>}
            </div>
            {footer?.(query, close)}
            {clear && (
              <button
                type="button"
                className="detach"
                onClick={() => {
                  clear()
                  close()
                }}
              >
                <Unplug size={14} />
                断开连接
              </button>
            )}
          </div>,
          trigger.current?.closest('dialog') ?? document.body,
        )}
    </>
  )
}
