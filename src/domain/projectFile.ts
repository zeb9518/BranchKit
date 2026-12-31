import { effectOps } from './effects.ts'
import { objectProblem } from './objects.ts'
import { operators } from './conditions.ts'
import { z } from 'zod'
import { type Project, validate } from './graph.ts'

export const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,80}$/)
  .refine((s) => !Object.hasOwn(Object.prototype, s))
const point = z.strictObject({
  x: z.number().min(-1e7).max(1e7),
  y: z.number().min(-1e7).max(1e7),
})
export const objectSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(32),
  category: z.string().trim().min(1).max(24),
})
export const variableSchema = z.strictObject({
  objectId: id.optional(),
  id,
  name: z.string().trim().min(1).max(32),
  value: z.number(),
})
export const kindSchema = z.enum([
  'start',
  'story',
  'choice',
  'end',
  'condition',
  'effect',
  'random',
  'loop',
  'event',
])
export const eventFields = {
  weight: z.number().positive().max(1000000).optional(),
  cooldown: z.number().int().min(0).max(1000).optional(),
}
export const probability = z.number().min(0).max(100).multipleOf(0.01).optional()
export const timeoutSeconds = z.number().int().min(1).max(300)
const rule = z.strictObject({ variable: id, op: z.enum(operators), value: z.number() })
const group = z.strictObject({ match: z.enum(['all', 'any']), rules: z.array(rule).min(1) })
const unmet = z.enum(['disable', 'hide'])
export const choiceCondition = z.union([rule.extend({ unmet }), group.extend({ unmet })]).optional()
export const choiceEffects = z
  .array(z.strictObject({ variable: id, op: z.enum(effectOps), value: z.number() }))
  .optional()
const port = z.strictObject({
  ...eventFields,
  action: z.number().int().min(0).max(255).optional(),
  reply: z.string().optional(),
  failure: z.string().optional(),
  id,
  label: z.string(),
  to: id.optional(),
  probability,
  condition: choiceCondition,
  effects: choiceEffects,
})
export const extras = {
  setup: z
    .strictObject({
      mode: z.enum(['draw', 'draft', 'points']),
      count: z.number().int().min(1).max(100),
      pool: z.number().int().min(1).max(100).optional(),
      items: z
        .array(z.strictObject({ label: z.string(), effects: choiceEffects.unwrap() }))
        .min(1)
        .max(100),
    })
    .optional(),
  condition: group.optional(),
  timing: z
    .union([
      z.strictObject({ mode: z.enum(['auto', 'manual', 'skip']) }),
      z.strictObject({
        mode: z.literal('timed'),
        seconds: z.number().min(0.5).max(300),
      }),
    ])
    .optional(),
  stage: z.string().max(40).optional(),
  speaker: z.string().max(40).optional(),
  objective: z.string().max(80).optional(),
  encounter: id.optional(),
  ending: id.optional(),
  visual: z.string().optional(),
  risk: z.strictObject({ chance: z.number().positive().max(100), to: id }).optional(),
}
const node = z.strictObject({
  media: z
    .strictObject({
      background: id.optional(),
      portrait: id.optional(),
      character: z.string().max(40).optional(),
    })
    .optional(),
  id,
  kind: kindSchema,
  ...extras,
  timeout: z.strictObject({ seconds: timeoutSeconds, portId: id }).optional(),
  position: point,
  title: z.string(),
  text: z.string(),
  ports: z.array(port).max(256),
  variable: z.string(),
  op: z.string(),
  value: z.number(),
})
const note = z.strictObject({
  stage: z.string().max(40).optional(),
  id,
  position: point,
  width: z.number().positive().max(1e5),
  height: z.number().positive().max(1e5),
  text: z.string(),
  color: z.number().int().min(0).max(4),
})
export const projectSchema = z
  .strictObject({
    player: id.optional(),
    libraries: z.array(id).max(256).optional(),
    id,
    name: z.string().trim().min(1).max(32),
    genre: z.string().max(16),
    objects: z.array(objectSchema).optional(),
    variables: z.array(variableSchema),
    nodes: z.array(node).min(1).max(2000),
    notes: z.array(note).optional(),
  })
  .superRefine((p, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    const ids = new Set<string>()
    for (const a of [...p.nodes, ...(p.notes ?? []), ...p.nodes.flatMap((n) => n.ports)]) {
      if (ids.has(a.id)) fail('节点、出口或便签 ID 重复')
      ids.add(a.id)
    }
    const problem = objectProblem(p)
    if (problem) fail(problem)
    if (p.nodes.filter((n) => n.kind === 'start').length !== 1) fail('需要一个开始节点')
    const variables = new Set(p.variables.map((v) => v.id))
    for (const n of p.nodes) {
      if (n.setup && (n.kind !== 'story' || !p.player)) fail('互动设置仅适用于互动剧情')
      if (n.setup?.items.some((item) => item.effects.some((e) => !variables.has(e.variable))))
        fail('候选项缺少属性')
      for (const port of n.ports) {
        if (!port.effects) continue
        if (n.kind !== 'choice') fail('仅选项分支可以设置执行效果')
        if (port.effects.some((e) => !variables.has(e.variable)))
          fail('「' + port.label + '」的执行效果引用了不存在的属性')
      }
      if (n.timeout && (n.kind !== 'choice' || !n.ports.some((o) => o.id === n.timeout!.portId)))
        fail('限时选择需要有效的默认选项')
      if (n.condition && n.kind !== 'condition') fail('仅条件判断节点支持节点级条件组合')
      if (n.kind !== 'choice' && n.kind !== 'event' && n.ports.some((o) => o.condition))
        fail('仅选项与动态事件可以设置触发条件')
      if (n.kind !== 'event' && n.ports.some((o) => o.weight !== undefined || o.cooldown !== undefined))
        fail('仅动态事件可以设置权重与冷却')
      if (n.kind !== 'random' && n.ports.some((o) => o.probability !== undefined))
        fail('仅随机分支可以设置概率')
      if (n.timing && n.kind !== 'story') fail('仅剧情节点支持推进设置')
      if (n.risk && (n.kind === 'start' || n.kind === 'end')) fail('开始和结束节点不支持提前结局')
      const total = n.ports.length
      if (
        n.kind === 'choice' || n.kind === 'random' || n.kind === 'event'
          ? total < 2
          : total !== (n.kind === 'condition' || n.kind === 'loop' ? 2 : n.kind === 'end' ? 0 : 1)
      )
        fail('出口数量错误：' + n.title)
      if (n.kind === 'condition' && !operators.some((op) => op === n.op)) fail('判断运算符无效')
      if (n.kind === 'effect' && !effectOps.some((op) => op === n.op)) fail('赋值运算符无效')
    }
  })
export const fileSchema = z.strictObject({
  format: z.literal('branchkit.studio'),
  version: z.literal(1),
  project: projectSchema,
})
export function toFile(p: Project) {
  return {
    format: 'branchkit.studio' as const,
    version: 1 as const,
    project: projectSchema.parse(p),
  }
}
export function parseFile(input: unknown): Project {
  const result = fileSchema.safeParse(input)
  if (!result.success)
    throw Error(
      '请导入 BranchKit Studio v1 项目 JSON。' +
        result.error.issues[0].path.join('.') +
        ' ' +
        result.error.issues[0].message,
    )
  return result.data.project
}
export function playable(p: Project) {
  const checked = projectSchema.parse(p)
  const problems = validate(checked)
  if (problems.length)
    throw Error('请先修复流程中的 ' + problems.length + ' 个问题。' + problems[0].message)
  return checked
}
export function freeName(projects: Project[], name: string) {
  let proposal = name
  for (let i = 2; projects.some((q) => q.name === proposal); i++) {
    const suffix = ' (' + i + ')'
    proposal = name.slice(0, 32 - suffix.length) + suffix
  }
  return proposal
}
