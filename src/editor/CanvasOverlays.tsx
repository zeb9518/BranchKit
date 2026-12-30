import { useViewport } from '@xyflow/react'
import { PanelsTopLeft } from 'lucide-react'
import type { Guide } from './alignment'
import type { regions } from './Stages'

type Areas = ReturnType<typeof regions>

// Keep viewport subscriptions on the layers that track the canvas.
export function StageRegions({ areas }: { areas: Areas }) {
  const { zoom, x: dx, y: dy } = useViewport()
  return areas.map((a) => (
    <div
      key={a.name}
      className="stage-region"
      style={{
        left: dx + (a.x - 24) * zoom,
        top: dy + (a.y - 60) * zoom,
        width: (a.r - a.x + 48) * zoom,
        height: (a.b - a.y + 84) * zoom,
        borderColor: a.color + '75',
        background: a.color + '0b',
      }}
    />
  ))
}

export function StageLabels({
  areas,
  playing,
  edit,
  select,
}: {
  areas: Areas
  playing: boolean
  edit: (name: string) => void
  select: (ids: string[]) => void
}) {
  const { zoom, x: dx, y: dy } = useViewport()
  return areas.map((a) => (
    <div
      key={a.name}
      className="stage-label"
      style={{
        left: dx + (a.x - 12) * zoom,
        top: dy + (a.y - 49) * zoom,
        transform: 'scale(' + zoom + ')',
        color: a.color,
      }}
    >
      <button disabled={playing} title="编辑分区" onClick={() => edit(a.name)}>
        <PanelsTopLeft size={15} />
        {a.name}
      </button>
      <button disabled={playing} title="选中整个分区" onClick={() => select(a.ids)}>
        {a.ids.length} 节点
      </button>
    </div>
  ))
}

export function SnapGuides({ guides }: { guides: Guide[] }) {
  const { zoom, x: dx, y: dy } = useViewport()
  return (
    <svg className="snap-guides" aria-hidden="true">
      {guides.map((g) =>
        g.axis === 'x' ? (
          <line
            key="x"
            x1={dx + g.at * zoom}
            x2={dx + g.at * zoom}
            y1={dy + g.from * zoom}
            y2={dy + g.to * zoom}
          />
        ) : (
          <line
            key="y"
            y1={dy + g.at * zoom}
            y2={dy + g.at * zoom}
            x1={dx + g.from * zoom}
            x2={dx + g.to * zoom}
          />
        ),
      )}
    </svg>
  )
}
