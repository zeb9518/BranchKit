import { type Project, type Block, type Port, layout } from '../domain/graph.ts'
import { type ConditionRule } from '../domain/conditions.ts'
import { birth, endings, stats, quests, realms, type Place } from './world.ts'
import { questIds, scene } from './game.ts'
import { strands } from './encounters.ts'
import { dialogue, reactions } from './dialogue.ts'

export const scheduled = [
  'school',
  'pursuit',
  'age',
  'thunder',
  'reunion',
  'promote',
  'break',
  'rest',
  ...questIds.flatMap((k) => [k + '-1', k + '-2']),
]
export const finalIds = Object.keys(endings)
export const derived = {
  lamp: '河灯去向',
  turn: '已过回合',
  pending: '待办事件',
  finish: '结局编号',
  ready: '修为圆满',
  chance: '奇缘机会',
  jade: '可遇传承',
  foe: '可遇宿敌',
  dark: '可遇禁术',
  beast: '可遇幼兽',
  root: '灵根编号',
}
export const inkId = 'wenxian-ink-02'
const lesson = { id: 'sect_lesson', label: '请教长老', to: 'teach', weight: 3, cooldown: 2 }
function rulesKey(ports: Port[]) {
  // Importing or syncing a project changes JSON property order.
  return JSON.stringify(ports, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  )
}

// Keep the original fallback, port IDs and positions, including in pre-update saves.
// Only upgrade the built-in pool when its connections and rules are untouched.
export function upgradeLessons(saved: Project, template: Project) {
  if (saved.id !== inkId || saved.player !== 'wenxian' || template.id !== inkId) return
  const target = saved.nodes.find((n) => n.id === 'sectPool' && n.kind === 'event')
  const next = template.nodes.find((n) => n.id === 'sectPool')?.ports
  if (!target || !next?.some((port) => port.id === lesson.id)) return
  if (!saved.nodes.some((n) => n.id === lesson.to && n.encounter === 'teach')) return
  if (saved.nodes.some((n) => n.id === lesson.id || n.ports.some((port) => port.id === lesson.id)))
    return
  if (rulesKey(target.ports) === rulesKey(next.filter((port) => port.id !== lesson.id)))
    target.ports.splice(-1, 0, { ...lesson })
}
export function inkProject(): Project {
  const life = birth(35)
  const p: Project = {
    id: inkId,
    player: 'wenxian',
    name: '凡人问仙 · 水墨版',
    genre: '修仙奇谭',
    nodes: [],
    variables: Object.entries({ ...stats, ...derived }).map(([id, name]) => ({ id, name, value: 0 })),
  }
  let stage = '序章 · 三声叩门'
  let sequence = 0
  const link = (to: string, label = '继续'): Port => ({ id: 'out_' + ++sequence, label, to })
  const node = (
    id: string,
    kind: Block['kind'],
    title: string,
    ports: Port[],
    extra: Partial<Block> = {},
  ) => {
    const n: Block = {
      id,
      kind,
      title,
      ports,
      stage,
      position: { x: 0, y: 0 },
      variable: '',
      value: 0,
      op: '≥',
      text: '',
      ...extra,
    }
    p.nodes.push(n)
    return n
  }
  const rule = (variable: string, value: number, op: ConditionRule['op'] = '='): ConditionRule => ({
    variable,
    op,
    value,
  })
  const pool = (
    id: string,
    title: string,
    entries: [string, string, number, number, ...ConditionRule[]][],
    fallback: string,
    label = '继续',
  ) =>
    node(id, 'event', title, [
      ...entries.map(([to, label, weight, cooldown, ...rules]): Port => ({
        ...link(to, label),
        weight,
        cooldown,
        ...(rules.length ? { condition: { match: 'all', rules, unmet: 'hide' } } : {}),
      })),
      link(fallback, label),
    ])
  const story = (
    id: string,
    title: string,
    visual: Place,
    objective: string,
    speaker: string,
    text: string,
    to: string,
  ) =>
    node(id, 'story', title, [link(to)], {
      visual,
      objective,
      speaker,
      text,
      timing: { mode: 'manual' },
    })
  function encounter(id: string, to = 'verdict', key = id, realm = 1) {
    life.event = key
    life.v.realm = realm
    const card = scene(life)
    const [speaker, objective, text] = dialogue[key] ?? [
      '旁白',
      key === 'study' ? '完成今日功课' : card.title,
      card.text,
    ]
    const ports = card.options.map((o, i) => {
      const [reply, failure] = reactions[key]?.[i] ?? []
      const label =
        key === 'test' && i === 1 ? '先问许翁' : key === 'jade-0' && i === 0 ? '接过残玉' : o.label
      return {
        ...link(to, label),
        action: i,
        ...(reply ? { reply } : {}),
        ...(failure ? { failure } : {}),
      }
    })
    return node(id, 'choice', key === 'break' ? '叩关破境' : card.title, ports, {
      encounter: key,
      objective,
      speaker,
      text,
      visual: card.place,
    })
  }
  node('start', 'start', '凡人问仙', [link('opening')])
  story(
    'opening',
    '溪口村的清晨',
    'village',
    '赴村口之约',
    '旁白',
    '十六岁那年，村口那块哑了十六年的石头，忽然响了。\n许翁：慢些，别把石盘碰倒了。今儿这场测灵，村里只剩你一个。',
    'test',
  )
  encounter('test', 'page')
  encounter('page', 'hurt')
  encounter('hurt', 'school')
  encounter('school')
  const retry = encounter('retry', 'verdict', 'school')
  Object.assign(retry, {
    title: '最后一张名帖',
    objective: '重新择师',
    text: '我替你留着这张空帖。名额还剩一个。\n我：若还是落选呢？\n云岫真人：莫怕。天下这么大，哪座青山不能修行？',
  })
  stage = '仙途 · 每回调度'
  pool(
    'verdict',
    '此生是否已尽',
    finalIds
      .slice(0, 5)
      .map((id, i) => [
        id === 'ascended' ? 'answer' : id,
        Object.values(endings)[i][0],
        1,
        0,
        rule('finish', i + 1),
      ]),
    'cycle',
    '下一回',
  )
  node('cycle', 'loop', '修行岁月', [link('chapters', '循环体'), link('springAgain', '次数用尽')], {
    value: 26,
  })
  node('seasons', 'effect', '岁月行气', [link('agenda')], { variable: 'qi', op: '+=', value: 11 })
  pool(
    'agenda',
    '先赴旧约',
    scheduled.map((id, i) => [
      id === 'school' ? 'retry' : id,
      (
        {
          school: '落选补投',
          pursuit: '追兵',
          age: '寿元将尽',
          thunder: '渡天劫',
          reunion: '故人重逢',
          promote: '晋升',
          break: '叩关',
          rest: '养伤',
        } as Record<string, string>
      )[id] ??
        dialogue[id]?.[1] ??
        '续缘 ' + id,
      1,
      0,
      rule('pending', i + 1),
    ]),
    'journey',
    '循迹',
  )
  stage = '家书 · 灯火归处'
  pool(
    'chapters',
    '故乡的来信',
    [
      ['firstLetter', '河灯来信', 1, 0, rule('turn', 6)],
      ['secondLetter', '旧路再逢', 1, 0, rule('turn', 13)],
      ['findLamp', '天门回声', 1, 0, rule('turn', 21)],
    ],
    'seasons',
    '行路',
  )
  story(
    'firstLetter',
    '第一封信',
    'town',
    '找到寄信的药师',
    '叶知微',
    '你找的是这张纸吧？许翁托我送来的。\n我：上面画了盏河灯，底下还有一行小字。\n叶知微：我替你念吧。「等我回来的时候，怕认不得家门，给我留盏灯。」',
    'lamp',
  )
  node(
    'lamp',
    'choice',
    '愿灯归处',
    [
      {
        ...link('home', '挂在自家屋檐下'),
        reply: '我：娘在外头走了这么远。回头时，总该看得见家。\n叶知微：我每年替你添一次灯油。你放心。',
      },
      {
        ...link('river', '放进河里，送到天门'),
        reply: '我：我等不及了。要是河水能把它送上天呢？\n叶知微：那就点两根灯芯，路上风大。',
      },
    ],
    {
      speaker: '叶知微',
      visual: 'town',
      objective: '替母亲点一盏灯',
      text: '我找了纸和竹篾，照着画扎了一盏。你想把它放在哪儿？',
    },
  )
  node('home', 'effect', '檐下留灯', [link('seasons')], { variable: 'lamp', op: '=', value: 1 })
  node('river', 'effect', '河中放灯', [link('seasons')], { variable: 'lamp', op: '=', value: 2 })
  story(
    'secondLetter',
    '纸上的旧路',
    'bamboo',
    '查清母亲的去向',
    '沈鹤年',
    '当年我只送了她一程。那张残页上，画的正是她走过的路。\n我：天门……我娘去那里做什么？\n沈鹤年：守门。等门外有人应她第三声，她才走得出来。\n我：所以村口的石头，响了三下。',
    'seasons',
  )
  node(
    'findLamp',
    'condition',
    '那盏灯呢',
    [link('eaves', '挂在屋檐'), link('lastLetter', '漂向天门')],
    { variable: 'lamp', op: '=', value: 1 },
  )
  story(
    'eaves',
    '屋檐下的客人',
    'village',
    '接过灯下的信',
    '叶知微',
    '这些年，我每年都来添油。昨夜来时，灯竟是满的。\n旁白：灯下有一行墨迹，还是湿的。\n娘：这条路娘记下了。夜里凉，别总在外头等。',
    'seasons',
  )
  story(
    'lastLetter',
    '给十六岁的你',
    'village',
    '听完最后一封信',
    '旁白',
    '那盏河灯终于漂回了溪口村。两根灯芯之间，藏着一张小纸条。\n娘：若你到了门前，敲三下就好。若你留在人间，也替娘好好看一看春天。',
    'seasons',
  )
  stage = '历练 · 山海人间'
  pool(
    'journey',
    '此行机缘',
    [
      ['ordinary', '日常修行', 9, 0, rule('chance', 0)],
      ['sectPool', '宗门差事', 6, 1, rule('chance', 0), rule('sect', 0, '>')],
      ['wanderPool', '江湖事', 5, 1, rule('chance', 0)],
      ['marketPool', '入城', 3, 2, rule('chance', 0)],
      ['fortune', '奇缘', 1, 0, rule('chance', 1)],
    ],
    'meditate',
    '闭关',
  )
  pool(
    'ordinary',
    '修炼与探索',
    [
      ['meditate', '借药行气', 6, 2],
      ['spring', '冷泉洗髓', 3, 4],
      ['portal', '秘境', 4, 2, rule('realm', 1, '≥')],
      ['studyPool', '本境修炼', 7, 1],
      ['robber', '截道', 2, 4, rule('realm', 1, '≥'), rule('realm', 3, '≤')],
      ['shade', '讨魔', 3, 4, rule('realm', 3, '≥')],
    ],
    'studyPool',
  )
  pool(
    'studyPool',
    '随境界选功课',
    realms.slice(1, 7).map((r, i) => ['study' + (i + 1), r, 1, 0, rule('realm', i + 1)]),
    'study0',
    '凡人',
  )
  for (let i = 0; i < 7; i++) encounter('study' + i, 'verdict', 'study', i)
  for (const id of [
    'meditate',
    'spring',
    'portal',
    'robber',
    'shade',
    'pursuit',
    'rest',
    'break',
    'age',
    'thunder',
  ])
    encounter(id)
  stage = '山门 · 恩义去留'
  pool(
    'sectPool',
    '门中诸事',
    [
      ['aid', '同门求援', 6, 2],
      ['garden', '药园', 5, 1],
      ['bully', '账房', 3, 3, rule('rank', 4, '<')],
      ['duel', '大比', 8, 2, rule('rank', 2, '≥')],
      ['crisis', '守山', 4, 30, rule('realm', 2, '≥')],
      ['archive', '入阁', 5, 2, rule('rank', 3, '≥')],
      ['elderDuty', '收徒', 6, 1, rule('rank', 5)],
      ['leave', '下山', 1, 6],
    ],
    'teach',
    '长老考察',
  )
  pool(
    'wanderPool',
    '山下行旅',
    [
      ['jackal', '山魈', 3, 2, rule('realm', 3, '<')],
      ['invite', '玄水邀约', 3, 5, rule('sect', 0), rule('realm', 1, '≥')],
      ['friend', '知微之约', 9, 30, rule('friend', 2, '≥')],
      ['letter', '旧信', 9, 30, rule('villager', 1, '≥')],
      ['conflict', '争宝', 4, 3],
    ],
    'bounty',
    '悬赏',
  )
  pool(
    'marketPool',
    '坊市来客',
    [
      ['chest', '机缘宝匣', 4, 1, rule('coin', 10, '≥')],
      ['auction', '竞拍', 4, 1],
    ],
    'conflict',
  )
  for (const id of [
    'reunion',
    'promote',
    'aid',
    'garden',
    'bully',
    'duel',
    'crisis',
    'archive',
    'elderDuty',
    'leave',
    'teach',
    'jackal',
    'invite',
    'friend',
    'letter',
    'conflict',
    'bounty',
    'chest',
    'auction',
  ])
    encounter(id)
  stage = '奇缘 · 四段因果'
  pool(
    'fortune',
    '择取奇缘',
    questIds.map((k) => [k + '-0', quests[k], strands[k].weight, 0, rule(k, 1)]),
    'ordinary',
  )
  for (const key of questIds) for (let i = 0; i < 3; i++) encounter(key + '-' + i)
  stage = '终章 · 一生一卷'
  story(
    'answer',
    '门开了',
    'heaven',
    '应那第三声',
    '旁白',
    '你屈指敲了两下。第三下还没落，门就从里面开了。\n娘：长高了。\n我：娘，我来接你回家。\n旁白：她把手放进你掌心。天门之后，原来就是溪口村的春天。',
    'ascended',
  )
  story(
    'springAgain',
    '又一年春',
    'village',
    '把路留给后来人',
    '旁白',
    '村口的桃树又开了。一个孩子跑过来，拉住你的衣角。\n孩子：先生，石头里有人敲门。\n我：我知道。来，咱们一起应她。',
    'legacy',
  )
  for (const [id, [title, text]] of Object.entries(endings))
    node(id, 'end', title, [], {
      ending: id,
      text,
      visual: id === 'ascended' ? 'heaven' : id === 'failed' ? 'thunder' : 'village',
    })
  layout(p)
  // The fallback alone rarely fires because the garden and aid have short cooldowns.
  p.nodes.find((n) => n.id === 'sectPool')!.ports.splice(-1, 0, { ...lesson })
  return p
}
