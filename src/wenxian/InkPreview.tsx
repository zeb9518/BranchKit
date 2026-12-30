import { useRef } from 'react'
import { RotateCcw, ArrowLeft } from 'lucide-react'
import { useModal } from '../shared/useModal'
import type { Project } from '../domain/graph'
import { useInkPreview } from './studio'

export function InkPreview({
  project,
  start,
  close,
}: {
  project: Project
  start?: string
  close: () => void
}) {
  const { dialog, dismiss } = useModal(close)
  const frame = useRef<HTMLIFrameElement>(null)
  const html = useInkPreview(project, frame, close, start)
  return (
    <dialog className="ink-preview" ref={dialog} onCancel={close}>
      <div>
        <button onClick={dismiss}>
          <ArrowLeft size={17} />
          返回编排
        </button>
        <span>
          {start
            ? '从「' + project.nodes.find((n) => n.id === start)?.title + '」试玩 · 初始属性'
            : project.name}
        </span>
        <button onClick={() => frame.current?.contentWindow?.postMessage('branchkit:restart', '*')}>
          <RotateCcw size={16} />
          重新试玩
        </button>
      </div>
      <iframe
        title="水墨试玩"
        ref={frame}
        sandbox="allow-scripts"
        srcDoc={html}
        onLoad={() => frame.current?.focus()}
      />
    </dialog>
  )
}
