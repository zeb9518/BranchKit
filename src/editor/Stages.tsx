import { useState } from 'react'
import { PanelsTopLeft, X } from 'lucide-react'
import { height, width, type Block, type Point } from '../domain/graph'
import { useStudio } from '../workspace/store'

export function regions(
  nodes: Block[],
  moving: Record<string, Point>,
  sizes: Record<string, { width: number; height: number }>,
) {
  const map = new Map<string, { x: number; y: number; r: number; b: number; ids: string[] }>()
  for (const n of nodes) {
    if (!n.stage) continue
    const { x, y } = moving[n.id] ?? n.position
    const box = map.get(n.stage) ?? { x, y, r: x, b: y, ids: [] }
    box.x = Math.min(box.x, x)
    box.y = Math.min(box.y, y)
    box.r = Math.max(box.r, x + width(n.kind))
    box.b = Math.max(box.b, y + (sizes[n.id]?.height ?? height(n)))
    box.ids.push(n.id)
    map.set(n.stage, box)
  }
  return [...map].map(([name, box], i) => ({
    name,
    ...box,
    color: ['#4675cb', '#098574', '#9255bd', '#b9701e'][i % 4],
  }))
}

export function StageEditor({
  nodes,
  ids,
  stage,
  close,
}: {
  nodes: Block[]
  ids: string[]
  stage: string
  close: () => void
}) {
  const edit = useStudio((s) => s.edit)
  const [name, rename] = useState(stage)
  const [chosen, set] = useState(
    nodes.filter((n) => (stage ? n.stage === stage : ids.includes(n.id))).map((n) => n.id),
  )
  function save(remove = false) {
    edit((q) => {
      for (const n of q.nodes) {
        if (stage && n.stage === stage) delete n.stage
        if (!remove && chosen.includes(n.id)) n.stage = name.trim()
      }
      for (const note of q.notes ?? []) {
        if (!stage || note.stage !== stage) continue
        if (remove) delete note.stage
        else note.stage = name.trim()
      }
    })
    close()
  }
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog" role="dialog" aria-label="分区设置">
        <div className="panel-head">
          <h3>{stage ? '编辑分区' : '创建分区'}</h3>
          <button className="icon" onClick={close}>
            <X />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label>
            分区名称
            <input
              autoFocus
              required
              maxLength={40}
              value={name}
              onChange={(e) => rename(e.target.value)}
              placeholder="例如 1–20 岁 · 求学"
            />
          </label>
          <div className="stage-tags">
            {[...new Set(nodes.map((n) => n.stage).filter(Boolean))].map((s) => (
              <button type="button" key={s} onClick={() => rename(s!)}>
                {s}
              </button>
            ))}
          </div>
          <p>已选 {chosen.length} 个节点 · 同名分区会合并，连线保持不变。</p>
          <div className="stage-list">
            {nodes.map((n) => (
              <label key={n.id}>
                <input
                  type="checkbox"
                  checked={chosen.includes(n.id)}
                  onChange={(e) =>
                    set(e.target.checked ? [...chosen, n.id] : chosen.filter((i) => i !== n.id))
                  }
                />
                {n.title}
                <small>{n.stage}</small>
              </label>
            ))}
          </div>
          <div className="row actions">
            {stage && (
              <button type="button" className="secondary danger" onClick={() => save(true)}>
                解散分区
              </button>
            )}
            <div className="grow" />
            <button className="primary" disabled={!chosen.length || !name.trim()}>
              <PanelsTopLeft size={15} />
              保存分区
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
