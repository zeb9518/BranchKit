import {
  conditionRules,
  conditionLabel,
  meetsCondition,
  nodeCondition,
  type ConditionGroup,
} from './conditions.ts'
import { choiceState, type ChoiceCondition } from './choices.ts'
import { distribution, randomPort, timeoutPort } from './branches.ts'
export const labels = {
  start: '开始',
  story: '剧情',
  choice: '选项分支',
  end: '结束',
  condition: '条件判断',
  effect: '变量赋值',
  random: '随机分支',
}
export type Kind = keyof typeof labels
export type Point = { x: number; y: number }
export type Port = {
  id: string
  label: string
  to?: string
  probability?: number
  condition?: ChoiceCondition
}
export type Block = {
  id: string
  kind: Kind
  position: Point
  title: string
  text: string
  stage?: string
  condition?: ConditionGroup
  timeout?: { seconds: number; portId: string }
  timing?: { mode: 'manual' | 'skip' | 'auto' } | { mode: 'timed'; seconds: number }
  speaker?: string
  visual?: string
  risk?: { chance: number; to: string }
  ports: Port[]
  variable: string
  op: string
  value: number
}
export type Variable = { id: string; name: string; value: number }
export type Note = {
  id: string
  position: Point
  text: string
  color: number
  width: number
  height: number
}
export type Project = {
  notes?: Note[]
  id: string
  name: string
  genre: string
  nodes: Block[]
  variables: Variable[]
}
export function canvasItems(p: Project): Array<Block | Note> {
  return [...p.nodes, ...(p.notes ?? [])]
}
export const uid = () => crypto.randomUUID()
export const width = (k: Kind) => (k === 'start' ? 160 : k === 'choice' ? 252 : k === 'end' ? 212 : 228)
export function outputs(n: Block): Port[] {
  return n.risk ? [...n.ports, { id: 'risk:' + n.id, label: '提前结局', to: n.risk.to }] : n.ports
}
export const height = (n: Block) => baseHeight(n) + (n.risk ? 39 : 0)
const baseHeight = (n: Block) =>
  n.kind === 'start'
    ? 60
    : n.kind === 'choice'
      ? 126 + n.ports.length * 39
      : n.kind === 'condition'
        ? 173
        : n.kind === 'random'
          ? 95 + n.ports.length * 39
          : n.kind === 'effect'
            ? 107
            : 123
export const isMulti = (k: Kind) => k === 'choice' || k === 'random'
export function block(kind: Kind, x: number, y: number, variable = ''): Block {
  const names =
    kind === 'end'
      ? []
      : isMulti(kind)
        ? ['选项 1', '选项 2']
        : kind === 'condition'
          ? ['满足', '不满足']
          : ['下一步']
  return {
    id: uid(),
    kind,
    position: { x, y },
    title: labels[kind],
    text: kind === 'end' ? '故事到此结束。' : '',
    ports: names.map((label) => ({ id: uid(), label })),
    variable,
    op: kind === 'effect' ? '+=' : '≥',
    value: kind === 'effect' ? 1 : 0,
  }
}
export function blank(name: string, genre: string): Project {
  const start = block('start', 0, 30),
    end = block('end', 570, 0)
  start.ports[0].to = end.id
  return { id: uid(), name, genre, nodes: [start, end], variables: [] }
}
export function demo(life = false): Project {
  const p = blank(life ? '人生选择器' : '青云问道', life ? '人生模拟' : '修真')
  const v = { id: uid(), name: life ? '经验' : '灵力', value: 50 }
  p.variables = [v, { id: uid(), name: life ? '积蓄' : '悟性', value: life ? 100 : 8 }]
  function make(k: Kind, x: number, y: number, title: string, text = ''): Block {
    return { ...block(k, x, y, v.id), title, text }
  }
  const a = make('start', 0, 211, '开始')
  const b = make(
    'choice',
    225,
    120,
    life ? '毕业之后' : '山门抉择',
    life ? '毕业在即，面对未来的生活，你会如何选择？' : '青云宗开山收徒，你站在山门前，将如何选择？',
  )
  const c = make(
    'story',
    572,
    0,
    life ? '前辈推荐' : '故人引荐',
    life ? '学长把你的作品集交给了心仪已久的工作室。' : '守山弟子认出信上印记，领你穿过云雾缭绕的石阶。',
  )
  const d = make('condition', 572, 155, life ? '经验判断' : '灵力判定')
  d.value = 60
  const e = make('effect', 572, 368, life ? '积累经验' : '潜心修炼')
  e.value = 10
  const f = make(
    'end',
    899,
    54,
    life ? '如愿入职' : '拜入仙门',
    life ? '你走进了梦想中的工作室，开始第一天的工作。' : '你顺利拜入青云宗，成为一名内门弟子。',
  )
  const g = make(
    'end',
    899,
    305,
    life ? '自由职业' : '散修之路',
    life ? '你开始独自接单，慢慢找到了自己的节奏。' : '你决定云游四方，在天地之间寻找自己的道。',
  )
  const choices = life
    ? ['冒险进山补拍作品', '参加面试', '独立接单']
    : ['出示引荐信', '参加入门试炼', '独自下山修行']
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
    const accident = make(
      'end',
      870,
      155,
      '未寄出的作品集',
      '山洪冲毁了便桥。你没能走出峡谷，背包里还装着没寄出的作品集。',
    )
    const trip = make(
      'story',
      555,
      0,
      '雨季写生',
      '暴雨将至，桥头亮起了警示灯。你想赶在天黑之前过桥，拍下最后一张照片。',
    )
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
    for (const n of [a, b, trip, accident]) n.stage = '1–20 岁 · 求学'
    for (const n of [c, d, e, f, g]) n.stage = '20–40 岁 · 职业'
    p.nodes.push(trip, accident)
  }
  return p
}
export type Issue = { id: string; message: string }
export function validate(p: Project): Issue[] {
  const issues: Issue[] = []
  const nodes = new Map(p.nodes.map((n) => [n.id, n]))
  const variables = new Set(p.variables.map((v) => v.id))
  const starts = p.nodes.filter((n) => n.kind === 'start')
  if (starts.length !== 1) issues.push({ id: '', message: '需要且只能有一个开始节点' })
  for (const n of p.nodes) {
    const fail = (message: string) => issues.push({ id: n.id, message })
    if (n.risk) {
      if (n.kind === 'start' || n.kind === 'end' || !(n.risk.chance > 0 && n.risk.chance <= 100))
        fail('提前结局概率需大于 0 且不超过 100%')
      if (nodes.get(n.risk.to)?.kind !== 'end') fail('提前结局必须连接到结束节点')
    }
    if (n.kind === 'random') {
      const { error } = distribution(n.ports)
      if (error) fail(error)
    }
    if (n.timeout && !timeoutPort(n)) fail('请选择有效的超时默认选项')
    if (!n.title.trim()) fail('请填写标题')
    if (['story', 'choice', 'end'].includes(n.kind) && !n.text.trim()) fail('请填写内容')
    if (n.kind === 'effect' && !variables.has(n.variable)) fail('请选择有效变量')
    if (n.kind === 'condition') {
      const rules = conditionRules(nodeCondition(n))
      if (!rules.length) fail('至少需要一条判断条件')
      const missing = rules.findIndex((rule) => !variables.has(rule.variable))
      if (missing !== -1) fail('请为第 ' + (missing + 1) + ' 条判断条件选择有效变量')
    }
    if (isMulti(n.kind) && n.ports.length < 2) fail('至少需要两个分支')
    for (const port of n.ports) {
      if (
        port.condition &&
        (n.kind !== 'choice' ||
          conditionRules(port.condition).some((rule) => !variables.has(rule.variable)))
      )
        fail('「' + port.label + '」的触发条件缺少有效的项目变量')
      if (!port.label.trim()) fail('请填写选项名称')
      const next = nodes.get(port.to ?? '')
      if (!next) fail('「' + port.label + '」未连接')
      if (next?.kind === 'start') fail('不能连接到开始节点')
    }
  }
  const seen = new Set<string>(),
    active = new Set<string>()
  function visit(n: Block) {
    if (active.has(n.id)) {
      issues.push({ id: n.id, message: '出现循环，请改接到后续节点' })
      return
    }
    if (seen.has(n.id)) return
    seen.add(n.id)
    active.add(n.id)
    for (const port of outputs(n)) {
      const child = nodes.get(port.to ?? '')
      if (child) visit(child)
    }
    active.delete(n.id)
  }
  if (starts[0]) visit(starts[0])
  for (const n of p.nodes) if (!seen.has(n.id)) issues.push({ id: n.id, message: '从开始节点无法到达' })
  return issues
}
export type Step = { id: string; values: Record<string, number>; note: string }
export function initial(p: Project): Step {
  return {
    id: p.nodes.find((n) => n.kind === 'start')!.id,
    values: Object.fromEntries(p.variables.map((v) => [v.id, v.value])),
    note: '',
  }
}
export function advance(p: Project, s: Step, choice?: string | null, draw = Math.random): Step {
  const n = p.nodes.find((n) => n.id === s.id)!
  const values = { ...s.values }
  let port = n.ports[0],
    note = ''
  if (n.kind === 'choice') {
    const { options, timeout } = choiceState(n, values, p.variables)
    const selected =
      choice === null ? timeout : options.find((o) => o.port.id === choice && !o.reason)?.port
    if (!selected) throw Error('没有可用的选项，请检查触发条件')
    port = selected
    note = (choice === null ? '超时 · ' : '') + port.label
  }
  if (n.kind === 'random') {
    port = randomPort(n.ports, draw())
    note = port.label
  }
  if (n.kind === 'condition') {
    const condition = nodeCondition(n)
    port = n.ports[meetsCondition(condition, values) ? 0 : 1]
    note = conditionLabel(condition, p.variables, values) + ' · ' + port.label
  }
  if (n.kind === 'effect') {
    const key = n.variable,
      x = values[key],
      v = n.value
    const name = p.variables.find((item) => item.id === key)?.name
    values[key] = n.op === '+=' ? x + v : n.op === '-=' ? x - v : v
    if (!Number.isFinite(values[key])) throw Error('数值超出范围')
    note = name + ' ' + x + ' → ' + values[key]
  }
  if (!port?.to) throw Error('没有可用的出口')
  if (n.risk && draw() * 100 < n.risk.chance)
    return {
      id: n.risk.to,
      values,
      note: [note, '触发提前结局 ' + n.risk.chance + '%'].filter(Boolean).join(' · '),
    }
  return { id: port.to, values, note }
}
export function layout(p: Project) {
  const depths = new Map<string, number>(),
    incoming = new Map(p.nodes.map((n) => [n.id, 0]))
  for (const n of p.nodes)
    for (const o of outputs(n)) if (o.to) incoming.set(o.to, (incoming.get(o.to) ?? 0) + 1)
  const queue = p.nodes.filter((n) => !incoming.get(n.id))
  for (const n of queue) {
    for (const o of outputs(n)) {
      const next = p.nodes.find((a) => a.id === o.to)
      if (!next) continue
      depths.set(next.id, Math.max(depths.get(next.id) ?? 0, (depths.get(n.id) ?? 0) + 1))
      incoming.set(next.id, incoming.get(next.id)! - 1)
      if (!incoming.get(next.id)) queue.push(next)
    }
  }
  // Keep named stages in separate horizontal bands after automatic layout.
  const groups = new Map<string, Block[]>()
  for (const n of [...p.nodes].sort((a, b) => (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0))) {
    const name = n.stage ? 'stage:' + n.stage : 'depth:' + (depths.get(n.id) ?? 0)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(n)
  }
  let x = 0
  for (const group of groups.values()) {
    const cols = new Map<number, Block[]>()
    for (const n of group) {
      const d = depths.get(n.id) ?? 0
      if (!cols.has(d)) cols.set(d, [])
      cols.get(d)!.push(n)
    }
    for (const [, col] of [...cols].sort(([a], [b]) => a - b)) {
      let y = -col.reduce((sum, n) => sum + height(n) + 55, 0) / 2
      for (const n of col) {
        n.position = { x, y }
        y += height(n) + 55
      }
      x += Math.max(...col.map((n) => width(n.kind))) + 98
    }
  }
}

// A provisional branch handle becomes a real option only after a successful connection.
export function destination(p: Project, handle: string) {
  const branch = p.nodes.find((n) => 'new:' + n.id === handle && isMulti(n.kind))
  if (!branch) return p.nodes.flatMap((n) => n.ports).find((o) => o.id === handle)
  if (branch.ports.length >= 256) return
  const label = (branch.kind === 'choice' ? '选项 ' : '分支 ') + (branch.ports.length + 1)
  const port: Port = { id: uid(), label }
  branch.ports.push(port)
  return port
}

// The same built-in project on two new devices must have the same identity.
export function example(life = false) {
  const p = demo(life)
  p.id = life ? 'branchkit-life' : 'branchkit-cultivation'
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
