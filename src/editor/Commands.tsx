import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CornerDownLeft, Search } from 'lucide-react'
export type Command = { title: string; key?: string; run: () => void }
export function Commands({ actions, close }: { actions: Command[]; close: () => void }) {
  const [query, setQuery] = useState('')
  const [cursor, highlight] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const items = actions.filter((c) =>
    (c.title + ' ' + (c.key ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  )
  function execute(c?: Command) {
    if (c) {
      close()
      c.run()
    }
  }
  return (
    <div
      className="overlay command-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog command-dialog" role="dialog" aria-label="快捷指令">
        <div className="command-input">
          <Search size={18} />
          <input
            autoFocus
            value={query}
            placeholder="搜索指令、节点或快捷键"
            onChange={(e) => {
              setQuery(e.target.value)
              highlight(0)
              list.current?.scrollTo(0, 0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                execute(items[cursor])
              }
              if (items.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
                e.preventDefault()
                const next = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                highlight(next)
                list.current?.children[next]?.scrollIntoView({
                  block: 'nearest',
                })
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="command-options" ref={list}>
          {items.map((item, i) => (
            <button
              key={item.title}
              className={cursor === i ? 'chosen' : ''}
              onMouseMove={() => highlight(i)}
              onClick={() => execute(item)}
            >
              {item.title}
              {item.key && <kbd>{item.key}</kbd>}
            </button>
          ))}
          {!items.length && <p>没有匹配的指令</p>}
        </div>
        <div className="command-hint">
          <ArrowUp size={13} />
          <ArrowDown size={13} /> 选择 <CornerDownLeft size={14} /> 执行
        </div>
      </div>
    </div>
  )
}
