import { CornerDownRight } from 'lucide-react'
import { Badge } from '../shared/NodeBadge'
import { labels, type Block, type Port } from '../domain/graph'
import { Select } from '../shared/Select'

export function TargetPicker({
  nodes,
  source,
  port,
  change,
}: {
  nodes: Block[]
  source: string
  port: Port
  change: (id?: string) => void
}) {
  const targets = nodes.filter((n) => n.kind !== 'start' && n.id !== source)
  const counts = new Map<string, number>(),
    order = new Map<string, number>()
  for (const n of targets) counts.set(n.title, (counts.get(n.title) ?? 0) + 1)
  const options = targets.map((n) => {
    const pos = (order.get(n.title) ?? 0) + 1
    order.set(n.title, pos)
    return {
      value: n.id,
      label: (n.title || labels[n.kind]) + (counts.get(n.title)! > 1 ? ' · ' + pos : ''),
      icon: <Badge kind={n.kind} />,
      hint: labels[n.kind],
      title: [n.stage, n.text || n.id].filter(Boolean).join(' · '),
    }
  })
  return (
    <div className="target-line">
      <CornerDownRight size={15} />
      <Select
        label={'连接到 ' + port.label}
        options={options}
        search="搜索节点名称或类型"
        value={port.to}
        placeholder="选择目标节点"
        change={change}
        clear={port.to ? () => change() : undefined}
      />
    </div>
  )
}
