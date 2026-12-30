import { useReactFlow, useStore } from '@xyflow/react'
import {
  Minus,
  Scan,
  Hand,
  MousePointer2,
  Command as CommandIcon,
  LayoutGrid,
  Magnet,
  StickyNote as NoteIcon,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Plus,
  PanelsTopLeft,
  X,
} from 'lucide-react'
import { useStudio } from '../workspace/store'
import { Icon } from '../shared/Icon'
import { canvasItems } from '../domain/graph'
import { alignNodes, distribute, type Sizes } from './alignment'
import { startDrag } from './drag'

function AlignmentTools({ ids, sizes, close }: { ids: string[]; sizes: Sizes; close: () => void }) {
  const edit = useStudio((s) => s.edit)
  function apply(fn: (items: ReturnType<typeof canvasItems>) => void) {
    const selected = new Set(ids)
    edit((q) => fn(canvasItems(q).filter((item) => selected.has(item.id))))
  }
  return (
    <div className="alignment-tools">
      <span>{ids.length < 2 ? '点击至少两个节点' : '已选 ' + ids.length + ' 个'}</span>
      {(
        [
          ['左对齐', 'x', 0, AlignHorizontalJustifyStart],
          ['水平居中', 'x', 0.5, AlignHorizontalJustifyCenter],
          ['右对齐', 'x', 1, AlignHorizontalJustifyEnd],
          ['顶部对齐', 'y', 0, AlignVerticalJustifyStart],
          ['垂直居中', 'y', 0.5, AlignVerticalJustifyCenter],
          ['底部对齐', 'y', 1, AlignVerticalJustifyEnd],
          ['水平等距分布', 'x', null, AlignHorizontalSpaceBetween],
          ['垂直等距分布', 'y', null, AlignVerticalSpaceBetween],
        ] as const
      ).map(([title, axis, anchor, Glyph]) => (
        <Icon
          key={title}
          title={title}
          disabled={ids.length < (anchor === null ? 3 : 2)}
          onClick={() =>
            apply((items) =>
              anchor === null ? distribute(items, sizes, axis) : alignNodes(items, sizes, axis, anchor),
            )
          }
        >
          <Glyph />
        </Icon>
      ))}
      <Icon title="退出对齐" onClick={close}>
        <X />
      </Icon>
    </div>
  )
}
export function CanvasTools({
  aligning,
  sizes,
  close,
  playing,
  hand,
  chooseMode,
  addNote,
  createStage,
  fit,
  toggleAlign,
  arrange,
  commands,
}: {
  aligning?: string[]
  sizes: Sizes
  close: () => void
  playing: boolean
  hand: boolean
  chooseMode: (pan: boolean) => void
  addNote: () => void
  createStage: () => void
  fit: () => void
  toggleAlign: () => void
  arrange: () => void
  commands: () => void
}) {
  const rf = useReactFlow()
  const zoomPercent = useStore((s) => Math.round(s.transform[2] * 100))
  const snapping = useStudio((s) => s.snapping)
  const toggleSnap = useStudio((s) => s.toggleSnap)
  return (
    <>
      {aligning && <AlignmentTools ids={aligning} sizes={sizes} close={close} />}
      <div className="tools">
        <Icon title="选择" active={!hand} onClick={() => chooseMode(false)}>
          <MousePointer2 fill={!hand ? 'currentColor' : 'none'} />
        </Icon>
        <Icon title="平移画布" active={hand} onClick={() => chooseMode(true)}>
          <Hand />
        </Icon>
        <div className="sep" />
        <button
          className="icon note-tool"
          title="添加便签 (N) · 可拖到画布"
          aria-label="添加便签"
          disabled={playing}
          draggable={!playing}
          onDragStart={(e) => {
            startDrag(e, 'note')
          }}
          onClick={() => addNote()}
        >
          <NoteIcon />
        </button>
        <div className="sep" />
        <Icon title="创建分区" disabled={playing} onClick={createStage}>
          <PanelsTopLeft />
        </Icon>
        <Icon title="缩小" onClick={() => void rf.zoomOut()}>
          <Minus />
        </Icon>
        <button title="恢复 100%" className="zoom" onClick={() => void rf.zoomTo(1)}>
          {zoomPercent}%
        </button>
        <Icon title="放大" onClick={() => void rf.zoomIn()}>
          <Plus />
        </Icon>
        <Icon title="适应画布 (F)" onClick={fit}>
          <Scan />
        </Icon>
        <div className="sep" />
        <button
          className={'icon ' + (snapping ? 'active' : '')}
          title={snapping ? '关闭对齐吸附 · 按住 Alt 暂停' : '开启对齐吸附'}
          aria-label="对齐吸附"
          aria-pressed={snapping}
          onClick={toggleSnap}
        >
          <Magnet />
        </button>
        <Icon title="多选对齐" disabled={playing} active={!!aligning} onClick={toggleAlign}>
          <AlignHorizontalJustifyStart />
        </Icon>
        <Icon title="自动布局" disabled={playing} onClick={arrange}>
          <LayoutGrid />
        </Icon>
        <div className="sep" />
        <button
          className="command-trigger"
          title="快捷指令 (⌘ / Ctrl + K)"
          aria-label="快捷指令"
          onClick={commands}
        >
          <CommandIcon size={15} /> K
        </button>
      </div>
    </>
  )
}
