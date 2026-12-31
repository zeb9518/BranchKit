import { blank, uid, block, type Kind, type Project, type Block } from '../src/domain/graph.ts'
export function demo(life = false): Project {
  const p = blank(life ? '测试项目乙' : '测试项目甲', '测试')
  const v = { id: uid(), name: life ? '经验' : '灵力', value: 50 }
  p.variables = [v, { id: uid(), name: life ? '积蓄' : '悟性', value: life ? 100 : 8 }]
  function make(k: Kind, x: number, y: number, title: string, text = ''): Block {
    return { ...block(k, x, y, v.id), title, text }
  }
  const a = make('start', 0, 211, '开始')
  const b = make('choice', 225, 120, '选择路径', '请选择一个选项。')
  const c = make('story', 572, 0, '流程分支', '第一段剧情文本，用于验证剧情推进。')
  const d = make('condition', 572, 155, life ? '经验判断' : '灵力判定')
  d.value = 60
  const e = make('effect', 572, 368, '增加数值')
  e.value = 10
  const f = make('end', 899, 54, '第一结局', '测试结束。')
  const g = make('end', 899, 305, '第二结局', '另一个结局。')
  const choices = ['进入剧情', '判断条件', '修改数值']
  a.ports[0].to = b.id
  b.ports = [c, d, e].map((n, i) => ({
    id: uid(),
    label: choices[i],
    to: n.id,
  }))
  c.ports[0].to = f.id
  d.ports[0].to = f.id
  d.ports[1].to = g.id
  e.ports[0].to = g.id
  p.nodes = [a, b, c, d, e, f, g]
  if (life) {
    const accident = make('end', 870, 155, '提前结束', '触发风险。')
    const trip = make('story', 555, 0, '风险节点', '可能提前结束。')
    c.position = { x: 1180, y: 0 }
    d.position = { x: 1180, y: 180 }
    e.position = { x: 1180, y: 400 }
    f.position.x = 1500
    g.position.x = 1500
    b.position.y = 230
    a.position.y = 320
    trip.ports[0].to = c.id
    trip.risk = { chance: 15, to: accident.id }
    b.ports[0].to = trip.id
    for (const n of [a, b, trip, accident]) n.stage = '第一阶段'
    for (const n of [c, d, e, f, g]) n.stage = '第二阶段'
    p.nodes.push(trip, accident)
  }
  return p
}
// Stable IDs let independent browser contexts test synchronization.
export function example(life = false) {
  const p = demo(life)
  p.id = life ? 'fixture-sections' : 'fixture-basic'
  const names = new Map<string, string>()
  p.variables.forEach((v, i) => names.set(v.id, 'var-' + i))
  p.nodes.forEach((n, i) => names.set(n.id, 'node-' + i))
  for (const v of p.variables) v.id = names.get(v.id)!
  for (const n of p.nodes) {
    n.id = names.get(n.id)!
    n.variable = names.get(n.variable) ?? ''
    for (const [i, o] of n.ports.entries()) {
      o.id = n.id + '-out-' + i
      o.to = names.get(o.to!)
    }
    if (n.risk) n.risk.to = names.get(n.risk.to)!
  }
  return p
}

export const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)
