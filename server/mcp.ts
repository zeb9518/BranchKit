import { qualifiedVariables } from '../src/domain/objects.ts'
import { setNodeCondition } from '../src/domain/conditions.ts'
import { choiceState } from '../src/domain/choices.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { library } from './library.ts'
import { bundle } from './runtime.ts'
import {
  block,
  blank,
  layout,
  validate,
  advance,
  stepBudget,
  initial,
  uid,
  type Project,
} from '../src/domain/graph.ts'
import {
  extras,
  eventFields,
  id,
  kindSchema,
  probability,
  choiceCondition,
  choiceEffects,
  timeoutSeconds,
  variableSchema,
  objectSchema,
  parseFile,
  toFile,
  playable,
} from '../src/domain/projectFile.ts'
import { offline, sourceZip } from '../src/export/doubridge.ts'
import { loadExtension } from './extension.ts'
import { assets, script } from '../src/export/handoff.ts'

const root = resolve(import.meta.dirname, '..')
const extension = await loadExtension(root)
function playerFor(p: Project) {
  if (!extension?.supports(p)) throw Error('当前项目依赖本机未安装的播放器，可继续导出 JSON。')
  return extension
}
const db = library(root)
const server = new McpServer({ name: 'branchkit', version: '1.0.0' })
const projectId = { projectId: id }
function get(key: string) {
  const p = db.all().find((p) => p.id === key)
  if (!p) throw Error('未找到项目。请先打开本地编辑器或创建项目。')
  return p
}
function result(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] }
}
function info(p: Project) {
  return {
    projectId: p.id,
    name: p.name,
    genre: p.genre,
    nodes: p.nodes.length,
    endings: p.nodes.filter((n) => n.kind === 'end').length,
  }
}
server.registerTool(
  'branchkit_list',
  { description: '列出本地项目和待接收项目，不包含回收站。', inputSchema: {} },
  () => result(db.all().map(info)),
)
server.registerTool(
  'branchkit_get',
  {
    description: '读取可继续编辑的项目 JSON，包含便签。',
    inputSchema: projectId,
  },
  ({ projectId }) => result(toFile(get(projectId))),
)
server.registerTool(
  'branchkit_import',
  {
    description: '导入 BranchKit Studio JSON 字符串为独立副本，可含草稿。',
    inputSchema: { json: z.string().max(1500000) },
  },
  ({ json }) => result(info(db.enqueue(parseFile(JSON.parse(json))))),
)
const scene = z.strictObject({
  id,
  kind: kindSchema,
  title: z.string(),
  text: z.string().optional(),
  ...extras,
  timeout: z
    .strictObject({ seconds: timeoutSeconds, defaultOption: z.number().int().positive() })
    .optional(),
  variable: id.optional(),
  op: z.string().optional(),
  value: z.number().optional(),
  ports: z
    .array(
      z.strictObject({
        label: z.string().optional(),
        to: id,
        probability,
        condition: choiceCondition,
        effects: choiceEffects,
        ...eventFields,
      }),
    )
    .max(256)
    .optional(),
})
server.registerTool(
  'branchkit_create',
  {
    description:
      '创建独立项目并自动布局。省略 nodes 创建空白项目。否则须有唯一 start。start/story/effect 一个出口，condition 按满足、不满足排序，单条判断使用 variable、op、value，多条使用节点的 condition: {match, rules}，不含 unmet。choice/random/event 至少两个，end 零个。loop 的 value 为 1 至 1000 的次数，按循环体和用尽出口排序，回路须经过循环体出口。event 按 weight 正权重抽取条件满足且冷却完成的事件，cooldown 表示接下来跳过的进入次数，最后一个出口为无条件兜底。story/choice/end 需要 text。stage 为分区名，risk.chance 为提前结局百分数，risk.to 指向 end。variable 使用变量 ID。story 的 timing.mode 可选 auto（默认按字数）、timed（timing.seconds 为 0.5–300 秒）、manual、skip。random 的 ports[].probability 为 0–100 的百分比，保留两位小数，省略则均分剩余概率。choice 可用 timeout.seconds（1–300 整秒）和 timeout.defaultOption（从 1 起的选项序号）。choice 的 ports[].condition 可指定 variable（项目变量 ID）、op（≥、>、=、≤、<、≠）、value（阈值）、unmet（disable 置灰、hide 隐藏）。组合条件使用 {match, rules, unmet}，match 为 all（全部满足）或 any（满足任意），rules 为非空数组，每项含 variable、op、value。choice 的 ports[].effects 可按执行顺序填写多个 {variable, op, value}，variable 为属性 ID，op 为 +=、-= 或 =，value 为数值。仅执行选中项的效果。多条支线可指向同一个后续节点汇合。',
    inputSchema: {
      name: z.string().trim().min(1).max(32),
      player: id.optional().describe('本机扩展播放器 ID。默认使用通用播放器。'),
      genre: z.string().max(16).default(''),
      objects: z
        .array(objectSchema)
        .optional()
        .describe(
          '项目对象，每项包含 id、name 和自定义分类 category。variables 的 objectId 可指向对象 ID，省略时为全局变量。',
        ),
      variables: z.array(variableSchema).default([]),
      nodes: z.array(scene).min(2).max(2000).optional(),
    },
  },
  ({ name, genre, variables, objects, nodes, player }) => {
    const p = blank(name, genre)
    if (player) {
      p.player = player
      playerFor(p)
    }
    if (objects) p.objects = objects
    p.variables = variables
    if (nodes)
      p.nodes = nodes.map(({ ports, timeout, ...data }) => {
        const base = block(data.kind, 0, 0)
        const outlets = (ports ?? []).map((o, i) => ({
          ...o,
          id: uid(),
          label: o.label ?? base.ports[i]?.label ?? '分支 ' + (i + 1),
        }))
        const node = { ...base, ...data, ports: outlets }
        if (node.kind === 'condition') {
          if (node.condition) setNodeCondition(node, node.condition)
          else if (data.value === undefined)
            node.value = variables.find((v) => v.id === node.variable)?.value ?? 0
        }
        if (timeout) {
          const target = outlets[timeout.defaultOption - 1]
          if (!target || data.kind !== 'choice') throw Error('限时选择需要有效的默认选项')
          node.timeout = { seconds: timeout.seconds, portId: target.id }
        }
        return node
      })
    const checked = playable(p)
    layout(checked)
    return result(info(db.enqueue(checked)))
  },
)
server.registerTool(
  'branchkit_validate',
  {
    description: '校验开始节点、分支、结局、变量、循环和可达性。',
    inputSchema: projectId,
  },
  ({ projectId }) => result(validate(get(projectId))),
)
server.registerTool(
  'branchkit_play',
  {
    description:
      '按当前可见选项序号（从 1 开始，含置灰项）执行剧情。disabledOptions 中的选项不可选，0 模拟限时选择超时，遇到未提供的选择时暂停。普通项目的 draws 为每次随机或提前结局判定的 [0,1) 样本。自定义播放器使用 seed 重放事件，默认为 1。draw 自动抽取，redraw 为 true 时开局重抽一次，draft 依次提交指定数量的不重复序号，points 每点提交一个序号，可重复。',
    inputSchema: {
      ...projectId,
      choices: z.array(z.number().int().nonnegative()).default([]),
      seed: z.number().int().positive().optional(),
      redraw: z.boolean().optional(),
      draws: z.array(z.number().min(0).lt(1)).default([]),
    },
  },
  ({ projectId, choices, draws, seed, redraw }) => {
    const p = playable(get(projectId))
    if (p.player) return result(playerFor(p).play(p, seed ?? 1, choices, redraw))
    const trace = []
    let step = initial(p)
    const budget = stepBudget(p)
    for (let i = 0; i < budget; i++) {
      const n = p.nodes.find((n) => n.id === step.id)!
      trace.push({ id: n.id, title: n.title, note: step.note })
      const state = n.kind === 'choice' ? choiceState(n, step.values, qualifiedVariables(p)) : undefined
      if (n.kind === 'end' || (state && !choices.length)) {
        const options = state?.options ?? []
        const disabled = options.flatMap(({ reason }, i) => (reason ? [{ option: i + 1, reason }] : []))
        return result({
          trace,
          values: step.values,
          text: n.text,
          options: options.map((o) => o.port.label),
          disabledOptions: disabled.length ? disabled : undefined,
          blocked: state?.blocked || undefined,
          timeout: state?.timeout && {
            seconds: n.timeout!.seconds,
            defaultOption: options.findIndex((o) => o.port.id === state.timeout!.id) + 1,
          },
        })
      }
      const pick = state ? choices.shift() : undefined
      const choice =
        pick === undefined ? undefined : pick === 0 ? null : state?.options[pick - 1]?.port.id
      step = advance(p, step, choice, () => draws.shift() ?? Math.random())
    }
    throw Error('超过最大步数')
  },
)
server.registerTool(
  'branchkit_assets',
  {
    description: '读取可玩项目的剧本和素材任务，按 path 交给素材生成工具。',
    inputSchema: projectId,
  },
  ({ projectId }) => {
    const p = playable(get(projectId))
    return result({
      script: script(p),
      assets: p.player ? playerFor(p).assets(p) : assets(p),
    })
  },
)
server.registerTool(
  'branchkit_export',
  {
    description:
      '导出到本地新文件。handoff 包含剧本、素材任务和源工程。doubridge 是待官方工具处理的源工程。',
    inputSchema: {
      ...projectId,
      format: z.enum(['json', 'html', 'handoff', 'doubridge']),
    },
  },
  ({ projectId, format }) => {
    const p = get(projectId)
    const suffix = {
      json: 'branchkit.json',
      html: 'html',
      handoff: 'production.zip',
      doubridge: 'doubridge.zip',
    }[format]
    const path = join(db.exportsDir, uid() + '.' + suffix)
    if (p.player && format !== 'json') {
      if (format === 'doubridge') throw Error('自定义播放器支持独立 HTML 和 handoff 交接包。')
      const data = playerFor(p).export(root, playable(p), format === 'html')
      writeFileSync(path, data, { flag: 'wx', mode: 0o600 })
      return result({ path, format })
    }
    const file =
      format === 'json'
        ? JSON.stringify(toFile(p), null, 2)
        : format === 'html'
          ? offline(p, bundle(root))
          : sourceZip(p, bundle(root), format === 'handoff')
    writeFileSync(path, file, { flag: 'wx', mode: 0o600 })
    return result({ path, format })
  },
)
await server.connect(new StdioServerTransport())
