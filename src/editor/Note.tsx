import { useRef, useState, type PointerEvent } from 'react'
import { useReactFlow, type Node, type NodeProps } from '@xyflow/react'
import { GripHorizontal, Trash2, Copy, Download } from 'lucide-react'
import { type Note } from '../domain/graph'
import { useStudio } from '../workspace/store'

const colors = [
  ['杏黄', '#fff4c4', '#efbf45'],
  ['薄荷绿', '#ddf6e9', '#49bb91'],
  ['天空蓝', '#e2efff', '#659ef2'],
  ['丁香紫', '#eee6ff', '#a189ea'],
  ['樱花粉', '#ffe6ec', '#ef899f'],
] as const

export type NoteNode = Node<
  {
    block: Note
    marked: boolean
    focus: () => void
    copy: () => void
    remove: () => void
    autoFocus: boolean
    readOnly: boolean
  },
  'note'
>

export function StickyNote({ data, selected }: NodeProps<NoteNode>) {
  const { block: note, readOnly } = data
  const edit = useStudio((s) => s.edit)
  const { getZoom } = useReactFlow()
  const start = useRef<{ x: number; y: number; zoom: number } | null>(null)
  const [preview, resize] = useState<{ width: number; height: number }>()
  const [, background, accent] = colors[note.color]
  function download() {
    const link = document.createElement('a')
    const url = URL.createObjectURL(new Blob([note.text], { type: 'text/plain;charset=utf-8' }))
    link.href = url
    link.download = '便签-' + note.id.slice(0, 8) + '.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function patch(value: Partial<Note>, group?: string) {
    edit((q) => {
      const target = q.notes?.find((m) => m.id === note.id)
      if (target) Object.assign(target, value)
    }, group)
  }
  function dimensions(e: PointerEvent) {
    const { x, y, zoom } = start.current!
    return {
      width: Math.max(220, Math.round(note.width + (e.clientX - x) / zoom)),
      height: Math.max(110, Math.round(note.height + (e.clientY - y) / zoom)),
    }
  }
  return (
    <div
      className={'sticky' + (selected || data.marked ? ' marked' : '') + (readOnly ? ' readonly' : '')}
      style={{
        background: 'light-dark(' + background + ', color-mix(in srgb,' + background + ' 17%,#101725))',
        borderColor: accent + '85',
        width: preview?.width ?? note.width,
        height: preview?.height ?? note.height,
      }}
    >
      <div className="note-header" title="拖动便签">
        <GripHorizontal size={18} />
        <div className="note-colors nodrag">
          {colors.map(([name, , color], index) => (
            <button
              key={name}
              title={name}
              aria-pressed={note.color === index}
              style={{ background: color }}
              onClick={(e) => {
                e.stopPropagation()
                data.focus()
                if (note.color !== index) patch({ color: index })
              }}
            />
          ))}
        </div>
        <button
          title="下载为 TXT"
          className="nodrag"
          onClick={(e) => {
            e.stopPropagation()
            download()
          }}
        >
          <Download size={14} />
        </button>
        <button
          title="复制便签"
          className="nodrag"
          onClick={(e) => {
            e.stopPropagation()
            data.copy()
          }}
        >
          <Copy size={14} />
        </button>
        <button
          title="删除便签"
          className="nodrag"
          onClick={(e) => {
            e.stopPropagation()
            data.remove()
          }}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <textarea
        className="nodrag nopan nowheel"
        aria-label="便签内容"
        placeholder="写点什么…"
        value={note.text}
        readOnly={readOnly}
        autoFocus={data.autoFocus}
        spellCheck={false}
        onFocus={() => {
          if (!readOnly) data.focus()
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.nativeEvent.isComposing) e.currentTarget.blur()
        }}
        onChange={(e) => patch({ text: e.target.value }, 'note:' + note.id)}
      />
      {!readOnly && (
        <div
          className="note-grip nodrag nopan"
          title="调整便签大小"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            start.current = { x: e.clientX, y: e.clientY, zoom: getZoom() }
            data.focus()
          }}
          onPointerMove={(e) => {
            if (start.current) resize(dimensions(e))
          }}
          onPointerUp={(e) => {
            if (!start.current) return
            const size = dimensions(e)
            start.current = null
            resize(undefined)
            if (size.width !== note.width || size.height !== note.height) patch(size)
          }}
          onPointerCancel={() => {
            start.current = null
            resize(undefined)
          }}
          onClick={(e) => e.stopPropagation()}
        />
      )}
    </div>
  )
}
