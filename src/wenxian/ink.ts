import { qualifiedVariables } from '../domain/objects.ts'
import { advance, initial, stepBudget, type Block, type Project, type Step } from '../domain/graph.ts'
import { choiceState } from '../domain/choices.ts'
import { scheduled, finalIds } from './inkProject.ts'
import {
  type Ending,
  type Life,
  type Place,
  birth,
  draw,
  stats,
  type Stat,
  realms,
  places,
  threshold,
  clamp,
  roots,
  talents,
} from './world.ts'
import { choose, scene, eligible, opportunity, questIds } from './game.ts'
import { direction, parseCue } from './atlas.ts'
import type { Option } from './story.ts'

export type Beat = { speaker: string; text: string; pose?: string }
export type InkRun = {
  life: Life
  step: Step
  page: number
  result?: { from: string; text: string; diff: string[] }
  transcript: Beat[]
  final?: string
}
function interpolate(value: string, s: Life) {
  return value
    .replaceAll('{下一境}', realms[s.v.realm + 1] ?? '天门')
    .replaceAll('{灵根}', roots[s.root].name)
    .replaceAll('{天赋}', talents[s.talent].name)
}
export function readLines(n: Block, s: Life, reply?: string) {
  const text = interpolate(reply ?? n.text, s)
  const lines: Beat[] = []
  for (const [index, paragraph] of text
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .entries()) {
    const cue = parseCue(paragraph, reply ? '旁白' : n.speaker || '旁白')
    const speaker = cue.speaker
    const pose = cue.pose ?? direction(n.id, speaker, index, !!reply)
    let body = cue.text
    while (body) {
      let size = body.length
      if (size > 50) {
        const cuts = [...body.slice(0, 50).matchAll(/[，。！？；、…]/g)]
        size = cuts.length && cuts.at(-1)!.index! > 16 ? cuts.at(-1)!.index! + 1 : 50
      }
      lines.push({ speaker, text: body.slice(0, size), ...(pose ? { pose } : {}) })
      body = body.slice(size)
    }
  }
  return lines
}
export function locationOf(n: Block): Place {
  return n.visual && Object.hasOwn(places, n.visual) ? (n.visual as Place) : 'village'
}
export function current(p: Project, r: InkRun) {
  const n = p.nodes.find((n) => n.id === (r.result?.from ?? r.step.id))
  if (!n) throw Error('当前节点已移除，请重新试玩')
  return n
}
export function endingNode(p: Project, s: Life) {
  return p.nodes.find((n) => n.kind === 'end' && n.ending === s.end)
}
export function begin(p: Project, seed: number, start?: string): InkRun {
  const life = birth(seed),
    step = initial(p)
  if (start && p.nodes.some((n) => n.id === start)) step.id = start
  // A non-zero project value overrides a rolled stat. Other project variables run normally.
  for (const v of p.variables) if (Object.hasOwn(stats, v.id) && v.value) life.v[v.id as Stat] = v.value
  const r: InkRun = { life, step, page: 0, transcript: [] }
  sync(r)
  settle(p, r)
  return r
}
function sync(r: InkRun) {
  const s = r.life,
    v = s.v
  v.realm = clamp(Math.floor(v.realm), 0, 6)
  v.sect = clamp(Math.floor(v.sect), 0, 4)
  v.rank = clamp(Math.floor(v.rank), 0, 5)
  v.maxHp = Math.max(1, v.maxHp)
  v.hp = clamp(v.hp, 0, v.maxHp)
  v.luck = clamp(v.luck)
  v.wisdom = clamp(v.wisdom)
  v.qi = clamp(v.qi, 0, threshold(s))
  s.peak = Math.max(s.peak, v.realm)
  const ready = Number(v.qi >= threshold(s))
  const key = s.event || (v.hp < 32 ? 'rest' : ready ? (v.realm === 6 ? 'thunder' : 'break') : '')
  Object.assign(r.step.values, v, {
    turn: s.turn,
    root: s.root + 1,
    ready,
    pending: scheduled.indexOf(key) + 1,
    finish: finalIds.indexOf(s.end ?? '') + 1,
  })
}
function settle(p: Project, r: InkRun) {
  const s = r.life
  const budget = stepBudget(p)
  for (let i = 0; i < budget; i++) {
    const n = current(p, r)
    if (n.kind === 'end') {
      s.end = finalIds.includes(n.ending ?? '') ? (n.ending as Ending) : (s.end ?? 'legacy')
      r.final = n.id
      return
    }
    if (n.kind === 'choice' || (n.kind === 'story' && n.timing?.mode !== 'skip')) {
      if (n.encounter) {
        s.event = n.encounter
        const q = questIds.find((k) => s.event.startsWith(k + '-'))
        if (q && !s.quests[q]) s.quests[q] = { step: 0, at: s.turn, status: '进行中' }
      }
      return
    }
    if (n.kind === 'loop') {
      const candidates = eligible(s)
      const chance = Object.keys(s.quests).length < 2 && candidates.length && draw(s) < opportunity(s)
      Object.assign(
        r.step.values,
        { chance: Number(chance) },
        Object.fromEntries(questIds.map((k) => [k, Number(candidates.includes(k))])),
      )
    }
    r.step = advance(p, r.step, undefined, () => draw(s))
    if (n.kind === 'effect' && Object.hasOwn(stats, n.variable)) {
      s.v[n.variable as Stat] = r.step.values[n.variable]
      if (s.v.hp <= 0 || s.v.age >= s.v.life) {
        s.end = s.v.hp <= 0 ? 'slain' : 'exhausted'
        const end = endingNode(p, s)
        if (end) r.step.id = end.id
      }
      sync(r)
    }
  }
  throw Error('自动推进超出安全步数，请检查循环与事件出口。')
}
export type InkOption = { id: string; label: string; locked?: string; action?: number; rule?: Option }
export function choices(p: Project, r: InkRun): InkOption[] {
  const n = current(p, r)
  const card = n.encounter ? scene(r.life) : undefined
  return choiceState(n, r.step.values, qualifiedVariables(p)).options.map(({ port, reason }) => {
    const rule = port.action === undefined ? undefined : card?.options[port.action]
    return { id: port.id, label: port.label, action: port.action, rule, locked: reason ?? rule?.locked }
  })
}
// Page advances, player choices and automatic transitions share one serializable snapshot.
export function proceed(p: Project, r: InkRun, id?: string) {
  if (r.final) throw Error('已经结算')
  const s = r.life,
    n = current(p, r),
    lines = readLines(n, s, r.result?.text)
  const line = lines[r.page]
  if (!id && line) {
    r.transcript.push(line)
    if (++r.page < lines.length || (!r.result && n.kind === 'choice')) return
  }
  r.page = 0
  if (r.result) {
    delete r.result
    settle(p, r)
    return
  }
  if (n.kind === 'choice') {
    const selected = choices(p, r).find((o) => o.id === id)
    if (!selected || selected.locked) throw Error('这个选择尚不可用')
    const port = n.ports.find((o) => o.id === id)!
    r.transcript.push({ speaker: '我', text: port.label })
    r.step = advance(p, r.step, id, () => draw(s))
    if (n.encounter && port.action !== undefined) {
      const failed = choose(s, port.action, Infinity)
      const row = s.log.at(-1)!
      row.choice = port.label
      row.title = n.title
      row.place = locationOf(n)
      const custom = failed ? port.failure : port.reply
      if (custom?.trim()) row.result = interpolate(custom, s)
      r.result = { from: n.id, text: row.result, diff: row.diff }
      if (!s.end) sync(r)
      else {
        Object.assign(r.step.values, s.v, { finish: finalIds.indexOf(s.end) + 1 })
        // A terminal outcome takes precedence even if a custom branch bypasses the verdict.
        if (r.step.id !== 'verdict') r.step.id = endingNode(p, s)?.id ?? r.step.id
      }
    } else if (port.reply?.trim()) {
      r.result = { from: n.id, text: port.reply, diff: [] }
    }
  } else r.step = advance(p, r.step, undefined, () => draw(s))
  if (!r.result) settle(p, r)
}
