import { advance, type Project, type Block } from '../domain/graph.ts'
import { meetings, promotion, strands } from './encounters.ts'
import { costs, event, option, result, stories, type Scene, type Option } from './story.ts'
import {
  type Delta,
  type Life,
  type Quest,
  type Stat,
  type Place,
  admission,
  battle,
  chestOdds,
  clamp,
  draw,
  limit,
  lives,
  pick,
  ranks,
  realms,
  roll,
  roots,
  sects,
  stats,
  stipends,
  threshold,
  years,
  quests,
} from './world.ts'

const lessons: [string, Place, string, string, string][] = [
  ['听竹引气', 'bamboo', '竹梢随风起落，恰好是一呼一吸。', '随风吐纳', '截竹作剑'],
  ['炉火三更', 'room', '夜深炉冷，丹炉底下却还有一线火光。', '守火入定', '炼气淬身'],
  ['水中筑台', 'pool', '水中照出一座小小的道台，随波摇晃。', '凝神定台', '逆流练剑'],
  ['金丹照夜', 'cave', '金丹将整座山洞照得如同白昼。洞壁上浮出前人的刻痕。', '沿刻痕运气', '以丹火锻体'],
  ['元婴出窍', 'snow', '你第一次从雪峰上低头，看见自己正合眼枯坐。', '游神千里', '以雪炼骨'],
  ['一念化神', 'sand', '大漠上千万粒沙同时升起，都在等你的一念。', '观沙成界', '以风磨剑'],
  ['天门在望', 'heaven', '云海尽头的金门开了条缝，门后雷声隐隐。', '借霞光修炼', '引雷淬体'],
]
const study = (s: Life) => {
  const [title, place, text, a, b] = lessons[s.v.realm]
  return event(title, place, text, [
    option(
      a,
      '凝神修行 · 气血 +8',
      result('天地寂静，只听见自己的心跳。', { qi: 25 + s.v.realm, hp: 8 }),
    ),
    option(b, '体魄 +4', result('你将灵气一点点炼进筋骨。', { qi: 18, body: 4 })),
  ])
}
const all: Record<string, (s: Life) => Scene> = { ...stories, ...meetings, study }
export const questIds = Object.keys(strands) as Quest[]
export function scene(s: Life): Scene {
  const quest = questIds.find((id) => s.event.startsWith(id + '-'))
  const card = quest
    ? { ...strands[quest].nodes[Number(s.event.split('-')[1])](s), quest }
    : all[s.event](s)
  for (const opt of card.options) {
    if (opt.good.delta.qi)
      opt.hint = opt.hint.replace(/修为 \+\d+/, () => {
        const gain = Math.min(threshold(s) - s.v.qi, qiGain(s, opt.good.delta.qi!))
        return gain ? '修为 +' + gain : '修为已满'
      })
    const missing = costs(opt).find(([key, n]) => s.v[key] < n)
    if (missing) opt.locked = stats[missing[0]] + '不足'
    if (s.event === 'age' && opt.good.delta.realm && s.v.realm === 6) opt.locked = '渡劫需引天雷'
  }
  return card
}

export const activities = {
  train: '潜心修炼',
  explore: '外出历练',
  meet: '访友问道',
  trade: '坊市交易',
  chest: '机缘宝匣',
  rest: '调息养伤',
  leave: '辞别宗门',
  break: '尝试破境',
}
export type Action = keyof typeof activities
export function actions(s: Life): Action[] {
  const a: Action[] = ['train', 'explore', 'meet', 'trade', 'chest', 'rest']
  if (s.v.sect) a.push('leave')
  if (s.v.qi >= threshold(s)) a.unshift('break')
  return a
}
export function opportunity(s: Life) {
  return clamp(0.2 * (0.6 + s.v.luck / 125), 0, 0.45)
}
export function eligible(s: Life) {
  return questIds.filter((id) => !s.quests[id] && strands[id].requires(s))
}
function adventure(s: Life, action: Action) {
  const v = s.v
  if (action === 'explore' && Object.keys(s.quests).length < 2) {
    const pool = eligible(s)
    if (pool.length && draw(s) < opportunity(s)) {
      const q =
        pool[
          pick(
            s,
            pool.map((k) => strands[k].weight * (k === 'jade' && s.root === 3 ? 2 : 1)),
          )
        ]
      s.quests[q] = { step: 0, status: '进行中', at: s.turn }
      return q + '-0'
    }
  }
  type Entry = [string, number, unknown?]
  const familiar = s.talent === 3 ? 2 : 1
  const events: Record<string, Entry[]> = {
    train: [
      ['study', 5],
      ['meditate', 5],
      ['archive', 4, v.rank >= 3],
      ['teach', 4, v.sect],
      ['spring', 2, v.realm >= 2],
      ['garden', 3, v.sect],
    ],
    explore: [
      ['portal', 5, v.realm >= 1],
      ['robber', 4, v.realm >= 1 && v.realm < 4],
      ['jackal', 3, v.realm < 3],
      ['spring', s.root === 3 ? 6 : 3],
      ['shade', 5, v.realm >= 3],
      ['bounty', 4, !v.sect],
      ['crisis', 3, v.sect && v.realm >= 2],
      ['aid', 4, v.sect],
      ['conflict', 3],
      ['garden', 3, v.sect],
    ],
    meet: [
      ['duel', v.duel ? 3 : 9, v.rank >= 2],
      ['bully', 3, v.rank > 0 && v.rank < 4],
      ['garden', 5, v.sect],
      ['teach', 5, v.sect],
      ['aid', 5, v.sect],
      ['elderDuty', 7, v.rank === 5],
      ['conflict', 3],
      ['bounty', 6, !v.sect],
      ['invite', 2, !v.sect && v.realm >= 1],
      ['friend', 8 * familiar, v.friend >= 2],
      ['letter', 7 * familiar, v.villager],
    ],
    trade: [
      ['auction', 6],
      ['conflict', 2],
      ['bounty', 3, !v.sect],
    ],
  }
  if (!events[action]) return action
  const recent = s.log.slice(-4).map((e) => e.id)
  const pool = events[action].filter(
    ([id, , ok = true]) =>
      ok && (!['friend', 'letter', 'crisis'].includes(id) || !s.log.some((e) => e.id === id)),
  )
  const fresh = pool.filter(([id]) => !recent.includes(id))
  const options = fresh.length ? fresh : pool.filter(([id]) => id !== recent.at(-1))
  return options[
    pick(
      s,
      options.map(([, w]) => w),
    )
  ][0]
}
export function act(s: Life, a: Action) {
  if (s.end || s.event || !actions(s).includes(a)) throw Error('当前不能进行此行动')
  s.event = adventure(s, a)
}
function nextEvent(s: Life) {
  const v = s.v
  if (v.realm === 6 && v.qi >= threshold(s)) return 'thunder'
  if (v.life - v.age <= years[v.realm] * 2 && !s.log.some((x) => x.id === 'age')) return 'age'
  if (v.sect && v.elder >= 2 && v.rank < 4 && !s.log.some((x) => x.id === 'reunion') && draw(s) < 0.35)
    return 'reunion'
  const pending = questIds.filter((k) => {
    const q = s.quests[k]
    return q?.status === '进行中' && s.turn - q.at >= 2
  })
  if (pending.length && draw(s) < 0.65) {
    const k =
      pending[
        pick(
          s,
          pending.map(() => 1),
        )
      ]
    return k + '-' + s.quests[k]!.step
  }
  if (promotion(s) && !s.log.slice(-3).some((x) => x.id === 'promote')) return 'promote'
  return ''
}
export function wage(s: Life) {
  const v = s.v
  const income = stipends[v.rank] + sects[v.sect - 1].income
  return {
    coin: income,
    ...(v.rank < 3 ? { heal: 1 } : { pill: 1 }),
    ...(v.rank >= 4 ? { prep: 1 } : {}),
  }
}
function join(s: Life, i: number, rank: number) {
  Object.assign(s.v, { sect: i, rank, merit: 0, duel: 0, alone: 1 })
  s.wages = 0
  return result('你拜入' + sects[i - 1].name + '，获授' + ranks[rank] + '令牌与入门物资。', {
    ...wage(s),
    ...(rank >= 2 ? { art: 1 } : {}),
  })
}
function qiGain(s: Life, value: number) {
  return Math.round(value * (roots[s.root].speed + Math.min(3, s.v.changed) * 0.1))
}
function apply(s: Life, delta: Delta) {
  const v = s.v
  for (const [key, value] of Object.entries(delta) as [Stat, number][]) {
    v[key] += key === 'qi' && value > 0 ? qiGain(s, value) : value
  }
  v.qi = clamp(v.qi, 0, threshold(s))
  v.hp = clamp(v.hp, 0, v.maxHp)
  v.luck = clamp(v.luck)
  v.wisdom = clamp(v.wisdom)
  v.coin = Math.max(0, v.coin)
}
export const treasures = [
  result('修为丹化作三缕暖流。', { qi: 24 }),
  result('匣中是与你灵根相契的本命功法。', { art: 1, qi: 18 }),
  result('上品丹药力充盈，直抵本境瓶颈。', { qi: 180 }),
  result('洗髓珠重塑经脉，还留下了一层护身宝光。', { changed: 1, body: 8, gear: 1, qi: 65 }),
]
// Materialize just the current choice and probability branches. The Studio v1 interpreter
// and the offline player consume the same percentages, with no cyclic edges in either graph.
function resolve(s: Life, card: Scene, index: number) {
  const choice: Block = {
    id: 'choice',
    kind: 'choice',
    title: card.title,
    text: card.text,
    position: { x: 0, y: 0 },
    variable: '',
    op: '',
    value: 0,
    ports: card.options.map((o, i) => ({
      id: String(i),
      label: o.label,
      to: o.bad ? 'chance' : 'success',
    })),
  }
  const p: Project = { id: 'life', name: '凡人问仙', genre: '修仙', nodes: [choice], variables: [] }
  const step = advance(p, { id: choice.id, values: s.v, note: '' }, String(index))
  const opt = card.options[index]
  if (step.id === 'success') return opt.good
  p.nodes.push({
    ...choice,
    id: 'chance',
    kind: 'random',
    ports: [
      { id: 'yes', to: 'success', label: '成功', probability: opt.chance },
      { id: 'no', to: 'failure', label: '失手' },
    ],
  })
  return advance(p, step, undefined, () => draw(s)).id === 'success' ? opt.good : opt.bad!
}
function examine(s: Life, exam: number) {
  const index = roll(s, admission(s, exam - 1).odds)
  if (index) return join(s, exam, [0, 1, 2, 4][index])
  if (s.rejected) return result('第二张名帖也退了回来。你收好盘缠，做了散修。', { coin: 8, qi: 8 })
  s.rejected = exam
  return result('榜上没有你的名字。试试别家山门吧。', {}, { next: 'school' })
}
function reward(s: Life, opt: Option) {
  if (!opt.enemy) return
  const { strength, title } = battle(s, opt.enemy)
  if (strength > s.bestPower) {
    s.bestPower = strength
    s.best = title.split(' · ')[0]
  }
}
export function choose(s: Life, index: number, cap = limit) {
  if (s.end || !s.event) throw Error('未到选择时机')
  const card = scene(s),
    opt = card.options[index],
    id = s.event
  if (!opt || opt.locked) throw Error('选项不可用')
  const v = s.v,
    before = { ...v }
  let out = resolve(s, card, index)
  let failed = out === opt.bad
  for (const [key, n] of costs(opt)) v[key] -= n
  if (opt.exam) {out = examine(s, opt.exam);failed=!s.v.sect}
  if (opt.chest) out = treasures[roll(s, chestOdds(s))]
  if (opt.join) {
    const gift = join(s, opt.join, 2)
    apply(s, gift.delta)
  }
  if (opt.leave) {
    Object.assign(v, { sect: 0, rank: 0, merit: 0, duel: 0 })
    s.wages = 0
  }
  if (id === 'reunion' && index === 0) v.rank = 4
  if (out.delta.record) reward(s, opt)
  v.age += years[before.realm]
  apply(s, out.delta)
  if (v.realm > before.realm) {
    v.qi = 0
    v.prep = 0
    v.maxHp += 12
    v.hp = Math.min(v.maxHp, v.hp + 32)
    if (v.realm < 7) v.life += lives[v.realm] - lives[before.realm]
    s.peak = v.realm
  }
  s.turn++
  let text = out.text
  if (card.quest) {
    const q = s.quests[card.quest]!
    q.step++
    q.at = s.turn
    if (out.quest) q.status = out.quest
  }
  if (before.sect && v.sect && ++s.wages % 3 === 0) {
    apply(s, wage(s))
    text += ' 已领第' + s.wages / 3 + '期宗门俸禄。'
  }
  s.end =
    out.end ??
    (v.hp <= 0 ? 'slain' : v.age >= v.life ? 'exhausted' : s.turn >= cap ? 'legacy' : undefined)
  const diff = (Object.keys(stats) as Stat[])
    .filter((k) => k !== 'age' && v[k] !== before[k])
    .map((k) => {
      if (k === 'realm') return '突破至' + realms[v.realm]
      if (k === 'rank') return ranks[v.rank]
      if (k === 'sect') return v.sect ? sects[v.sect - 1].name : '已退宗'
      return stats[k] + (v[k] > before[k] ? '+' : '') + (v[k] - before[k])
    })
  s.log.push({
    id,
    place: card.place,
    title: card.title,
    choice: opt.label,
    result: text,
    diff,
    person: card.person,
    age: v.age,
    odds: opt.chance,
  })
  s.event = s.end
    ? ''
    : (out.next ?? ({ page: 'hurt', hurt: 'school' } as Record<string, string>)[id] ?? nextEvent(s))
  return failed
}
export function retire(s: Life) {
  if (!s.end) s.end = 'retreat'
}
export function honors(s: Life) {
  const v = s.v,
    flew = s.end === 'ascended'
  const rules: [unknown, string][] = [
    [flew && s.root === 3 && v.changed, '逆命天尊'],
    [flew && v.lord, '荒古大帝'],
    [flew && v.art >= 3, '无上仙尊'],
    [flew, '九霄真仙'],
    [s.end === 'failed', '半步登仙'],
    [v.loss >= 3 && !v.record, '修仙界第一倒霉蛋'],
    [v.realm >= 4 && (v.rank >= 4 || v.fame >= 4), '一方巨擘'],
    [v.realm >= 4, '云游真君'],
    [v.realm >= 3, '金丹真人'],
    [v.realm >= 2, '问道散人'],
    [v.realm >= 1, '山中炼气士'],
    [true, '山野闲人'],
  ]
  const badges: [unknown, string][] = [
    [s.quests.jade?.status === '完成', '上古传人'],
    [s.quests.dark?.status === '完成', v.curse ? '魔尊' : '斩魔者'],
    [s.quests.foe?.status === '完成', v.rival > 0 ? '一笑泯仇' : '宿敌清算'],
    [v.bond, flew ? '御兽道祖' : '神兽同行'],
    [v.upset, '越级反杀'],
    [v.friend >= 6, '红尘知己'],
    [!v.alone && s.turn >= limit - 1, '终身散修'],
    [v.age >= 116 && v.record && !v.loss, '百年不败'],
    [s.root === 3 && flew, '五灵根飞升'],
    [v.changed, '洗髓改命'],
  ]
  return {
    title: rules.find(([yes]) => yes)![1],
    badges: badges.filter(([yes]) => yes).map(([, t]) => t),
    threads: questIds.filter((k) => s.quests[k]).map((k) => quests[k] + ' · ' + s.quests[k]!.status),
  }
}
