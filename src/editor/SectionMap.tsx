import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowLeftRight,
  ChevronDown,
  CornerDownRight,
  Maximize2,
  X,
  Layers,
} from 'lucide-react'
import { setupNames } from '../domain/setup'
import { labels } from '../domain/graph'
import { extension } from '../player/extension'
import { Badge } from '../shared/NodeBadge'
import { sectionRows, type sectionGraph, type Section } from './sectionGraph'
import './sections.css'

const colors = ['#447dea', '#109c86', '#9869d8', '#d48640', '#c55c8d', '#5086a1', '#cf6561']
const title = (s: Section) => s.name || '未分区'
type Graph = ReturnType<typeof sectionGraph>
function Diagram({
  graph,
  enter,
  inspect,
  illustrated,
}: {
  graph: Graph
  enter: (name: string) => void
  inspect: (id: string) => void
  illustrated: boolean
}) {
  const { sections, edges } = graph
  const ref = useRef<HTMLDivElement>(null)
  const [{ w, h }, size] = useState({ w: 0, h: 0 })
  const [detail, expand] = useState<{ section: number; other?: number }>()
  const [highlight, select] = useState<number>()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      size({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const rows = sectionRows(graph)
  const layered =
    rows &&
    rows.length <= 6 &&
    rows.every((row) => row.length <= 4) &&
    w >= Math.max(...rows.map((row) => row.length)) * 194
  const compact = !layered && (w < 810 || h < 490 || sections.length > 9)
  const boardH = layered ? Math.max(h, rows.length * 144 - 28) : h
  const degree = sections.map((s) => edges.filter((e) => e.a === s || e.b === s).length)
  const hub = degree.indexOf(Math.max(...degree))
  const central = sections.length >= 4 && degree[hub] >= sections.length - 2
  const ring = sections.filter((s) => !central || s.index !== hub)
  // Keep linked peripheral sections next to each other, avoiding chords through the hub.
  if (central && !compact) {
    const cost = () =>
      edges.reduce((total, e) => {
        const i = ring.indexOf(e.a),
          j = ring.indexOf(e.b)
        if (i < 0 || j < 0) return total
        const d = Math.abs(i - j)
        return total + Math.min(d, ring.length - d) ** 2
      }, 0)
    for (let i = 1; i < ring.length - 1; i++) {
      const score = cost()
      const swap = () => {
        ;[ring[i], ring[i + 1]] = [ring[i + 1], ring[i]]
      }
      swap()
      if (cost() >= score) swap()
    }
  }
  const cw = layered
      ? Math.min(248, w / Math.max(...rows.map((row) => row.length)) - 24)
      : Math.min(224, Math.floor(w * 0.22)),
    ch = 96
  const pos = sections.map((s) => {
    if (layered) {
      const y = rows.findIndex((row) => row.includes(s))
      const row = rows[y]
      const spacing = Math.min(w / row.length, 340)
      return {
        x: w / 2 + (row.indexOf(s) - (row.length - 1) / 2) * spacing,
        y: ch / 2 + 8 + (y * (boardH - ch - 16)) / (rows.length - 1),
      }
    }
    const i = ring.indexOf(s)
    if (i < 0) return { x: w / 2, y: h / 2 }
    const a = Math.PI + (2 * Math.PI * i) / ring.length
    return {
      x: w / 2 + Math.cos(a) * (w / 2 - cw / 2 - 24),
      y: h / 2 + Math.sin(a) * (h / 2 - ch / 2 - 20),
    }
  })
  const current = detail && sections[detail.section]
  const other = detail?.other != null ? sections[detail.other] : undefined
  const links =
    current &&
    edges
      .filter((e) => e.a === current || e.b === current)
      .filter((e) => !other || e.a === other || e.b === other)
  function toggle(section: number, other?: number) {
    expand(detail?.section === section && detail.other === other ? undefined : { section, other })
  }
  function card(s: Section) {
    const selected = highlight === s.index
    const bg = illustrated && extension?.sectionImage(s.nodes)
    const outgoing = edges.filter((e) => e.a === s || (e.b === s && e.reverse.length))
    const count = s.nodes.filter((n) => n.kind === 'story' || n.kind === 'choice').length
    const end = s.nodes.filter((n) => n.kind === 'end').length
    const events = s.nodes.filter((n) => n.kind === 'event').length
    const steps = s.nodes.flatMap((n) => (n.setup ? [setupNames[n.setup.mode]] : []))
    const sub = steps.length
      ? steps.join(' → ')
      : [count && count + ' 段剧情', events && events + ' 事件池', end && end + ' 结局']
          .filter(Boolean)
          .join(' · ')
    return (
      <article
        key={s.index}
        className={'section-unit' + (selected ? ' emphasized' : '')}
        style={
          {
            '--accent': colors[s.index % colors.length],
            ...(!compact ? { left: pos[s.index].x, top: pos[s.index].y, width: cw, height: ch } : {}),
          } as React.CSSProperties
        }
      >
        <button
          className="section-face"
          title={'双击进入 ' + title(s)}
          aria-label={'分区 · ' + title(s)}
          onClick={() => select(s.index)}
          onDoubleClick={() => enter(s.name)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') enter(s.name)
          }}
        >
          {bg && <img alt="" src={bg} />}
          <span>
            <b>{String(s.index + 1).padStart(2, '0')}</b> {s.nodes.length} 节点
          </span>
          <strong>{title(s)}</strong>
          <small>{sub || '流程控制'}</small>
        </button>
        <button
          className="section-more"
          aria-label={'展开分区 ' + title(s)}
          aria-expanded={current === s}
          title="展开节点和关联分区"
          onClick={() => toggle(s.index)}
        >
          <ChevronDown size={16} />
        </button>
        {compact && (
          <div className="section-links">
            {outgoing.map((e) => {
              const next = e.a === s ? e.b : e.a
              return (
                <button key={next.index} onClick={() => toggle(s.index, next.index)}>
                  <ArrowRight size={12} />
                  {title(next).split(' · ')[0]} · {e.a === s ? e.forward.length : e.reverse.length}
                </button>
              )
            })}
            <button onClick={() => enter(s.name)}>
              进入 <Maximize2 size={12} />
            </button>
          </div>
        )}
      </article>
    )
  }
  return (
    <div
      ref={ref}
      className={'section-map' + (compact ? ' list-map' : layered ? ' layered-map' : '')}
      aria-label="分区关系图"
    >
      {!compact && (
        <svg className="section-lines" width={w} height={boardH} aria-hidden>
          <defs>
            {['base', 'active'].map((t) => (
              <marker
                id={'tip-' + t}
                key={t}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto-start-reverse"
              >
                <path d="M0 0L8 4L0 8Z" fill={t === 'active' ? 'var(--blue)' : '#8496b2'} />
              </marker>
            ))}
          </defs>
          {edges.map(({ a, b, reverse }, index) => {
            const one = pos[a.index],
              two = pos[b.index],
              dx = two.x - one.x,
              dy = two.y - one.y
            const t = Math.min((cw / 2 + 4) / Math.abs(dx), (ch / 2 + 4) / Math.abs(dy))
            const mid = (one.y + two.y) / 2
            const path = layered
              ? 'M' +
                one.x +
                ' ' +
                (one.y + ch / 2 + 2) +
                ' C' +
                one.x +
                ' ' +
                mid +
                ' ' +
                two.x +
                ' ' +
                mid +
                ' ' +
                two.x +
                ' ' +
                (two.y - ch / 2 - 4)
              : 'M' +
                (one.x + dx * t) +
                ' ' +
                (one.y + dy * t) +
                ' L' +
                (two.x - dx * t) +
                ' ' +
                (two.y - dy * t)
            const active = highlight === a.index || highlight === b.index
            const tip = active ? 'url(#tip-active)' : 'url(#tip-base)'
            return (
              <path
                key={index}
                d={path}
                fill="none"
                strokeWidth={active ? 2 : 1.5}
                stroke={active ? 'var(--blue)' : '#8496b2'}
                opacity={highlight == null || active ? 1 : 0.28}
                markerStart={reverse.length ? tip : undefined}
                markerEnd={tip}
              />
            )
          })}
        </svg>
      )}
      {!compact &&
        edges.map(({ a, b, forward, reverse }, i) => {
          const Icon = reverse.length ? ArrowLeftRight : ArrowRight
          const start = pos[a.index],
            end = pos[b.index]
          const text =
            title(a) +
            ' → ' +
            title(b) +
            ' · ' +
            forward.length +
            (reverse.length ? '，反向 ' + reverse.length : '')
          return (
            <button
              className="section-count"
              key={i}
              title={text}
              aria-label={text}
              style={{
                left: (start.x + end.x) / 2,
                top: (start.y + end.y) / 2,
                opacity: highlight == null || highlight === a.index || highlight === b.index ? 1 : 0.5,
              }}
              onClick={() => toggle(a.index, b.index)}
            >
              <Icon
                size={12}
                style={{ transform: 'rotate(' + Math.atan2(end.y - start.y, end.x - start.x) + 'rad)' }}
              />
              {forward.length + reverse.length}
            </button>
          )
        })}
      {sections.map(card)}
      {current && (
        <aside className="section-drawer" key={current.index + '-' + other?.index}>
          <div>
            <h3>{title(current)}</h3>
            <button className="icon" aria-label="收起分区" onClick={() => expand(undefined)}>
              <X size={16} />
            </button>
          </div>
          <button className="primary" onClick={() => enter(current.name)}>
            <Maximize2 size={14} />
            进入分区
          </button>
          {links?.map((e) => {
            const next = e.a === current ? e.b : e.a
            const rows = [...e.forward, ...e.reverse]
            return (
              <details key={next.index} open={!!other}>
                <summary>
                  {title(next)} <small>{rows.length} 条连接</small>
                </summary>
                {rows.map((r) => (
                  <button key={r.port.id} onClick={() => inspect(r.from.id)}>
                    <CornerDownRight size={13} />
                    <span>
                      {r.from.title} → {r.to.title}
                      <small>{r.port.label}</small>
                    </span>
                  </button>
                ))}
              </details>
            )
          })}
          <h4>
            <Layers size={15} />
            区内节点 · {current.nodes.length}
          </h4>
          {current.nodes.map((n) => (
            <button key={n.id} onClick={() => inspect(n.id)}>
              <Badge kind={n.kind} />
              {n.title || labels[n.kind]}
            </button>
          ))}
        </aside>
      )}
    </div>
  )
}
export function SectionMap(props: Parameters<typeof Diagram>[0]) {
  return (
    <div className="section-board">
      <div className="map-caption">
        <span>双击分区进入编排，点箭头展开节点</span>
        <span>连线数字为跨区路径总数</span>
      </div>
      <Diagram {...props} />
    </div>
  )
}
