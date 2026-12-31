import { setupProblem, type Setup } from './setup.ts'
import { applyEffects, effectOps, type Effect } from './effects.ts'
import { qualifiedVariables, type ProjectObject } from './objects.ts'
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
  loop: '有限循环',
  event: '动态事件',
}
export type Kind = keyof typeof labels
export type Point = { x: number; y: number }
export type Port = {
  id: string
  label: string
  to?: string
  probability?: number
  weight?: number
  cooldown?: number
  action?: number
  reply?: string
  failure?: string
  condition?: ChoiceCondition
  effects?: Effect[]
}
export type Block = {
  setup?: Setup
  media?: { background?: string; portrait?: string; character?: string }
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
  objective?: string
  encounter?: string
  ending?: string
  visual?: string
  risk?: { chance: number; to: string }
  ports: Port[]
  variable: string
  op: string
  value: number
}
export type Variable = { id: string; objectId?: string; name: string; value: number }
export type Note = {
  stage?: string
  id: string
  position: Point
  text: string
  color: number
  width: number
  height: number
}
export type Project = {
  objects?: ProjectObject[]
  libraries?: string[]
  player?: string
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
      : n.kind === 'condition' || n.kind === 'loop'
        ? 173
        : n.kind === 'random' || n.kind === 'event'
          ? 95 + n.ports.length * 39
          : n.kind === 'effect'
            ? 107
            : 123
export const isMulti = (k: Kind) => k === 'choice' || k === 'random' || k === 'event'
export function block(kind: Kind, x: number, y: number, variable = ''): Block {
  const names =
    kind === 'end'
      ? []
      : kind === 'event'
        ? ['事件 1', '兜底']
        : kind === 'loop'
          ? ['循环体', '次数用尽']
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
    value: kind === 'loop' ? 3 : kind === 'effect' ? 1 : 0,
  }
}
export function blank(name: string, genre: string): Project {
  const start = block('start', 0, 30),
    end = block('end', 570, 0)
  start.ports[0].to = end.id
  return { id: uid(), name, genre, nodes: [start, end], variables: [] }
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
    if (n.setup) {
      if (n.kind !== 'story' || !p.player) fail('互动设置仅适用于互动剧情')
      const problem = setupProblem(n.setup, variables)
      if (problem) fail(problem)
    }
    if (n.risk) {
      if (n.kind === 'start' || n.kind === 'end' || !(n.risk.chance > 0 && n.risk.chance <= 100))
        fail('提前结局概率需大于 0 且不超过 100%')
      if (nodes.get(n.risk.to)?.kind !== 'end') fail('提前结局必须连接到结束节点')
    }
    if (n.kind === 'random') {
      const { error } = distribution(n.ports)
      if (error) fail(error)
    }
    if (
      n.kind === 'loop' &&
      (n.ports.length !== 2 || !Number.isInteger(n.value) || n.value < 1 || n.value > 1000)
    )
      fail('循环需要两个出口，次数为 1 至 1000 的整数')
    if (n.kind === 'event') {
      const fallback = n.ports.at(-1)
      if (fallback?.condition || fallback?.cooldown) fail('兜底出口不能设置条件或冷却')
      if (
        n.ports.some(
          (o) =>
            !(Number.isFinite(o.weight ?? 1) && (o.weight ?? 1) > 0 && (o.weight ?? 1) <= 1000000) ||
            !Number.isInteger(o.cooldown ?? 0) ||
            (o.cooldown ?? 0) < 0 ||
            (o.cooldown ?? 0) > 1000,
        )
      )
        fail('事件权重须大于 0 且不超过 1000000，冷却须为 0 至 1000 的整数')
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
        ((n.kind !== 'choice' && n.kind !== 'event') ||
          conditionRules(port.condition).some((rule) => !variables.has(rule.variable)))
      )
        fail('「' + port.label + '」的触发条件缺少有效的项目变量')
      if (port.effects) {
        if (n.kind !== 'choice') fail('仅选项分支可以设置执行效果')
        for (const [i, effect] of port.effects.entries()) {
          const prefix = '「' + port.label + '」第 ' + (i + 1) + ' 条效果'
          if (!variables.has(effect.variable)) fail(prefix + '缺少有效属性')
          if (!effectOps.includes(effect.op) || !Number.isFinite(effect.value)) fail(prefix + '赋值无效')
        }
      }
      if (!port.label.trim()) fail('请填写选项名称')
      const next = nodes.get(port.to ?? '')
      if (!next) fail('「' + port.label + '」未连接')
      if (next?.kind === 'start') fail('不能连接到开始节点')
    }
  }
  const reachable = new Set<string>()
  const queue = [...starts]
  for (const n of queue) {
    if (reachable.has(n.id)) continue
    reachable.add(n.id)
    for (const o of outputs(n)) {
      const child = nodes.get(o.to ?? '')
      if (child) queue.push(child)
    }
  }
  // Once every finite loop has spent its budget, all remaining paths must be acyclic.
  const seen = new Set<string>(),
    active = new Set<string>()
  function visit(n: Block) {
    if (active.has(n.id)) {
      issues.push({ id: n.id, message: '出现无上限循环，请经过有限循环节点，并将次数用尽出口接向下游' })
      return
    }
    if (seen.has(n.id)) return
    seen.add(n.id)
    active.add(n.id)
    for (const port of outputs(n).slice(n.kind === 'loop' ? 1 : 0)) {
      const child = nodes.get(port.to ?? '')
      if (child) visit(child)
    }
    active.delete(n.id)
  }
  for (const n of p.nodes)
    if (!reachable.has(n.id)) issues.push({ id: n.id, message: '从开始节点无法到达' })
    else visit(n)
  return issues
}
export type Step = {
  id: string
  values: Record<string, number>
  note: string
  counts?: Record<string, number>
  ready?: Record<string, number>
}
export function stepBudget(p: Project) {
  return Math.min(
    50000,
    p.nodes.length * (1 + p.nodes.reduce((sum, n) => sum + (n.kind === 'loop' ? n.value : 0), 0)),
  )
}
export function drawEvent(n: Block, s: Step, draw: () => number) {
  const visit = (s.counts?.[n.id] ?? 0) + 1
  const eligible = n.ports
    .slice(0, -1)
    .filter(
      (o) => (s.ready?.[o.id] ?? 0) <= visit && (!o.condition || meetsCondition(o.condition, s.values)),
    )
  if (!eligible.length) return n.ports.at(-1)!
  let r = draw() * eligible.reduce((sum, o) => sum + (o.weight ?? 1), 0)
  return eligible.find((o) => (r -= o.weight ?? 1) < 0) ?? eligible.at(-1)!
}
export function initial(p: Project): Step {
  return {
    id: p.nodes.find((n) => n.kind === 'start')!.id,
    values: Object.fromEntries(p.variables.map((v) => [v.id, v.value])),
    note: '',
  }
}
export function advance(p: Project, s: Step, choice?: string | null, draw = Math.random): Step {
  const n = p.nodes.find((n) => n.id === s.id)!
  if (n.kind === 'choice') {
    const variables = qualifiedVariables(p)
    const { options, timeout } = choiceState(n, s.values, variables)
    const selected =
      choice === null ? timeout : options.find((o) => o.port.id === choice && !o.reason)?.port
    if (!selected) throw Error('没有可用的选项，请检查触发条件')
    return resolveChoice(n, s, selected, variables, draw, choice === null)
  }
  const values = { ...s.values }
  const state = { ...s, values }
  let port = n.ports[0],
    note = ''
  if (n.kind === 'random') {
    port = randomPort(n.ports, draw())
    note = port.label
  }
  if (n.kind === 'loop' || n.kind === 'event') {
    const count = (s.counts?.[n.id] ?? 0) + 1
    state.counts = { ...s.counts, [n.id]: count }
    if (n.kind === 'loop') {
      port = n.ports[count <= n.value ? 0 : 1]
      note = count <= n.value ? '循环 ' + count + ' / ' + n.value : '循环结束'
    } else {
      port = drawEvent(n, s, draw)
      if (port.cooldown) state.ready = { ...s.ready, [port.id]: count + port.cooldown + 1 }
      note = '抽取 · ' + port.label
    }
  }
  if (n.kind === 'condition') {
    const condition = nodeCondition(n)
    port = n.ports[meetsCondition(condition, values) ? 0 : 1]
    note = conditionLabel(condition, qualifiedVariables(p), values) + ' · ' + port.label
  }
  if (n.kind === 'effect') note = applyEffects(values, qualifiedVariables(p), [n])[0]
  return exitNode(n, port, state, note, draw)
}

// The caller checks availability before resolving any costs or rewards.
export function resolveChoice(
  n: Block,
  s: Step,
  port: Port,
  variables: Variable[],
  draw: () => number,
  timedOut = false,
) {
  const values = { ...s.values }
  const changes = applyEffects(values, variables, port.effects ?? [])
  const note = [timedOut && '超时', port.label, ...changes].filter(Boolean).join(' · ')
  return exitNode(n, port, { ...s, values }, note, draw)
}

function exitNode(n: Block, port: Port, state: Step, note: string, draw: () => number) {
  if (!port?.to) throw Error('没有可用的出口')
  if (n.risk && draw() * 100 < n.risk.chance)
    return {
      ...state,
      id: n.risk.to,
      note: [note, '触发提前结局 ' + n.risk.chance + '%'].filter(Boolean).join(' · '),
    }
  return { ...state, id: port.to, note }
}
export function layout(p: Project) {
  // Ignore only DFS back edges for layout. Preserve the real links for playback.
  const back = new Set<string>(),
    seen = new Set<string>(),
    active = new Set<string>()
  const nodes = new Map(p.nodes.map((n) => [n.id, n]))
  function scan(n: Block) {
    if (seen.has(n.id)) return
    seen.add(n.id)
    active.add(n.id)
    for (const o of outputs(n)) {
      const child = nodes.get(o.to ?? '')
      if (child && active.has(child.id)) back.add(o.id)
      else if (child) scan(child)
    }
    active.delete(n.id)
  }
  p.nodes.filter((n) => n.kind === 'start').forEach(scan)
  const forward = (n: Block) => outputs(n).filter((o) => !back.has(o.id))
  const depths = new Map<string, number>(),
    incoming = new Map(p.nodes.map((n) => [n.id, 0]))
  for (const n of p.nodes)
    for (const o of forward(n)) if (o.to) incoming.set(o.to, (incoming.get(o.to) ?? 0) + 1)
  const queue = p.nodes.filter((n) => !incoming.get(n.id))
  for (const n of queue) {
    for (const o of forward(n)) {
      const next = nodes.get(o.to ?? '')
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
  branch.ports.splice(branch.ports.length - (branch.kind === 'event' ? 1 : 0), 0, port)
  return port
}
