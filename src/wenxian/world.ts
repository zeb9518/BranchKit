import { randomPort } from '../domain/branches.ts'

export const places = {
  village: '山村',
  path: '山道',
  bamboo: '竹林',
  town: '城镇',
  gate: '宗门山门',
  room: '练功房',
  library: '藏经阁',
  ring: '比试台',
  garden: '药园',
  market: '坊市',
  cave: '洞府',
  field: '古战场',
  forest: '深林',
  pool: '冷泉',
  snow: '雪山',
  sand: '沙漠',
  ruins: '地下遗迹',
  portal: '秘境核心',
  heaven: '云海',
  thunder: '渡劫峰',
}
export type Place = keyof typeof places
export const realms = ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '渡劫', '飞升']
export const targets = [24, 62, 86, 124, 168, 148, 96]
export const lives = [50, 88, 180, 380, 800, 1550, 2800]
export const years = [1, 4, 11, 27, 68, 135, 260]
export const limit = 30
export const elements = ['金', '木', '水', '火', '土']
export const techniques = ['庚金剑诀', '青木长生诀', '沧浪诀', '焚天引', '镇岳经']
export const roots = [
  { name: '天灵根', weight: 10, count: 1, base: 88, speed: 1.22, trait: '吐纳快，修为收益高' },
  { name: '单灵根', weight: 25, count: 1, base: 72, speed: 1.09, trait: '专精一系，克敌时胜算更高' },
  { name: '多灵根', weight: 40, count: 3, base: 40, speed: 1.03, trait: '三系兼修，习得功法后战力更强' },
  { name: '五灵根', weight: 25, count: 5, base: 22, speed: 0.96, trait: '五行相济，更易遇到传承与洗髓' },
]
export const talents = [
  { name: '药性敏锐', weight: 25, trait: '采药时能辨出灵草' },
  { name: '脚底抹油', weight: 25, trait: '身法轻捷，更易逃脱' },
  { name: '剑心初成', weight: 25, trait: '挥剑时战力提升' },
  { name: '故人缘', weight: 25, trait: '更常重逢旧识，机缘 +8' },
]
export const origins = [
  ['采药人家的长子', '十六年里，你走遍了山里的小路，唯独不敢去云上的那一段。'],
  ['渡口船夫的孩子', '你自幼替人摆渡。今早渡过江的白衣人，却把一片竹叶当作船。'],
  ['铁匠铺的学徒', '师父打了一辈子铁，今天却叫你扔下风箱，去看一柄飞过村口的剑。'],
  ['驿站的小书吏', '你写过三百封家书。今日村里来了个道人，要问谁愿意远行。'],
]
export const cast = {
  elder: '沈鹤年',
  rival: '裴照',
  friend: '叶知微',
  master: '云岫真人',
  demon: '无相客',
  fox: '白霜',
  robber: '断岳散人',
  villager: '许翁',
}
export type Person = keyof typeof cast
export const sects = [
  {
    name: '赤炎宗',
    grade: '一流',
    aff: [3],
    need: 60,
    prefer: [0, 1],
    income: 5,
    odds: [45, 30, 23, 2],
  },
  {
    name: '玄水宗',
    grade: '一流',
    aff: [2],
    need: 65,
    prefer: [0, 1],
    income: 5,
    odds: [46, 28, 23, 3],
  },
  {
    name: '青岚宗',
    grade: '中等',
    aff: [1, 4],
    need: 45,
    prefer: [2],
    income: 2,
    odds: [20, 25, 45, 10],
  },
  {
    name: '百川门',
    grade: '小宗',
    aff: [0, 1, 2, 3, 4],
    need: 30,
    prefer: [2, 3],
    income: 0,
    odds: [8, 12, 55, 25],
  },
]
export const ranks = ['散修', '杂役', '外门', '内门', '亲传', '长老']
export const stipends = [0, 5, 12, 22, 28, 35]
export const quests = { jade: '上古传承', foe: '宿敌成长', dark: '魔道诱惑', beast: '神兽契约' }
export type Quest = keyof typeof quests
export const endings = {
  retreat: ['归隐红尘', '一盏灯，一溪月。你终于有空，读完当年那封家书。'],
  slain: ['仙途未竟', '故人寻遍了青山，只在石缝里拾回半截断剑。'],
  exhausted: ['大道无缘', '窗下老松又添一轮。你合上经卷，听见了故乡的雨。'],
  failed: ['渡劫未成', '最后一道雷落下。此后百年，峰顶的剑仍朝天鸣。'],
  ascended: ['白日飞升', '天门为你而开。山下有个孩子，正仰头看那一线剑光。'],
  legacy: ['一代宗师', '你把平生所悟写在薄纸上，压在村口那块测灵石下。'],
} as const
export type Ending = keyof typeof endings
export const stats = {
  qi: '修为',
  hp: '气血',
  maxHp: '气血上限',
  age: '年龄',
  life: '寿元',
  wisdom: '悟性',
  luck: '机缘',
  body: '体魄',
  coin: '灵石',
  pill: '破境丹',
  heal: '回春散',
  swift: '遁术',
  gear: '护身法宝',
  art: '本命功法',
  merit: '贡献',
  fame: '声望',
  prep: '根基',
  realm: '境界',
  sect: '宗门',
  rank: '身份',
  elder: '长老情分',
  rival: '裴照交情',
  friend: '知微交情',
  master: '师恩',
  villager: '乡情',
  changed: '洗髓',
  bond: '灵兽',
  curse: '魔气',
  duel: '大比',
  forbidden: '禁术',
  clue: '残玉',
  record: '胜场',
  loss: '败绩',
  upset: '越级反杀',
  lord: '斩魔',
  debt: '背诺',
  alone: '曾入宗',
}
export type Stat = keyof typeof stats
export type Values = Record<Stat, number>
export type Delta = Partial<Values>
export type Log = {
  id: string
  place: Place
  title: string
  choice: string
  result: string
  diff: string[]
  age: number
  odds?: number
  person?: Person
}
export type Life = {
  seed: number
  rng: number
  origin: number
  root: number
  talent: number
  affinity: number[]
  v: Values
  turn: number
  peak: number
  wages: number
  rejected: number
  event: string
  log: Log[]
  best: string
  bestPower: number
  end?: Ending
  quests: Partial<
    Record<Quest, { step: number; at: number; status: '进行中' | '完成' | '放弃' | '失败' }>
  >
}
export const clamp = (x: number, min = 0, max = 100) => Math.min(max, Math.max(min, x))
export function draw(s: { rng: number }) {
  s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0
  return s.rng / 4294967296
}
export function pick(s: { rng: number }, weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0)
  if (!total) throw Error('缺少可选事件')
  let x = draw(s) * total
  return weights.findIndex((w) => (x -= w) < 0)
}
// Round cumulative boundaries once. The very same percentages go to the UI and BranchKit.
export function normalize(weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0)
  let cum = 0,
    prev = 0
  return weights.map((w) => {
    const mark = Math.round(((cum += w) * 10000) / sum)
    const pct = (mark - prev) / 100
    prev = mark
    return pct
  })
}
export function roll(s: Life, odds: number[]) {
  return Number(
    randomPort(
      odds.map((probability, i) => ({ id: String(i), label: String(i), probability })),
      draw(s),
    ).id,
  )
}
export function birth(seed: number): Life {
  const r = { rng: seed >>> 0 }
  const root = pick(
      r,
      roots.map((x) => x.weight),
    ),
    talent = pick(
      r,
      talents.map((x) => x.weight),
    )
  const rand = (min: number, max: number) => min + Math.floor(draw(r) * (max - min + 1))
  const pool = [0, 1, 2, 3, 4],
    affinity = pool.map(() => 0)
  for (let i = 0; i < roots[root].count; i++)
    affinity[pool.splice(rand(0, pool.length - 1), 1)[0]] = rand(roots[root].base, root === 3 ? 80 : 100)
  const v = Object.fromEntries(Object.keys(stats).map((k) => [k, 0])) as Values
  const body = rand(6, 20)
  Object.assign(v, {
    hp: 80 + body,
    maxHp: 80 + body,
    age: 16,
    life: lives[0],
    wisdom: rand(34, 86),
    luck: rand(10, 92) + (talent === 3 ? 8 : 0),
    body,
    coin: 12,
    heal: 1,
  })
  const origin = rand(0, origins.length - 1)
  return {
    seed: seed >>> 0,
    ...r,
    origin,
    root,
    talent,
    affinity,
    v,
    turn: 0,
    peak: 0,
    wages: 0,
    rejected: 0,
    event: 'test',
    log: [],
    best: '',
    bestPower: 0,
    quests: {},
  }
}
export const affinityOf = (s: Life) => s.affinity.indexOf(Math.max(...s.affinity))
export const threshold = (s: Life) => targets[s.v.realm] ?? targets.at(-1)!
export const tier = (s: Life) => Math.min(2, Math.floor((s.v.qi * 3) / threshold(s)))
export const level = (s: Life) =>
  realms[s.v.realm] + (s.v.realm && s.v.realm < 7 ? ['初期', '中期', '后期'][tier(s)] : '')
export const route = (s: Life) =>
  s.v.sect ? sects[s.v.sect - 1].name + ' · ' + ranks[s.v.rank] : s.turn < 4 ? '山野凡人' : '散修'
export function admission(s: Life, i: number) {
  const a = sects[i],
    affinity = Math.max(...a.aff.map((x) => s.affinity[x]))
  const gate = a.aff.length === 5 ? '任一系' : a.aff.map((x) => elements[x]).join('或')
  const bonus =
    (affinity - [72, 70, 65, 72][i]) * 0.28 +
    (s.v.wisdom - 60) * 0.22 +
    (s.v.luck - 72) * 0.1 +
    (Number(a.prefer.includes(s.root)) - Number(a.prefer.includes(3))) * 12 +
    s.v.elder * 6
  const [fail, low, mid, high] = a.odds
  const odds = normalize([
    Math.max(1, fail - bonus * 0.7),
    Math.max(1, low - bonus * 0.3),
    Math.max(1, mid + bonus * 0.6),
    Math.max(1, high + bonus * 0.4),
  ])
  return { odds, affinity, need: gate + ' ≥ ' + a.need, allowed: affinity >= a.need }
}
export function chestOdds(s: Life) {
  const luck = (s.v.luck - 50) / 20,
    match = Math.round((Math.max(...s.affinity) - 60) / 15)
  return normalize([60 - luck - match, 25 + match, 10 + luck * 0.6, 5 + luck * 0.4])
}
export const power = (s: Life) => {
  const v = s.v
  return Math.round(
    (28 +
      v.body +
      v.realm * 26 +
      tier(s) * 6 +
      v.gear * 7 +
      v.art * (s.root === 2 ? 11 : 7) +
      v.bond * 10 +
      (s.talent === 2 ? 9 : 0)) *
      (0.55 + (0.45 * v.hp) / v.maxHp),
  )
}
export const opposition = {
  robber: { name: cast.robber, element: 4, realm: 2, force: 4 },
  rival: { name: cast.rival, element: 3, realm: 0, force: 5 },
  shade: { name: '伏骨魔君', element: 2, realm: 5, force: 12 },
  jackal: { name: '赤目山魈', element: 1, realm: 1, force: 2 },
}
export type Enemy = keyof typeof opposition
export function battle(s: Life, key: Enemy) {
  const foe = opposition[key],
    rank = foe.realm || s.v.realm
  const counter = s.affinity[[3, 0, 4, 2, 1][foe.element]] / 100
  const strength = 40 + rank * 26 + foe.force
  const gap = rank - s.v.realm
  const win = clamp(
    Math.round(55 + (power(s) - strength) * 0.93 - gap * 6 + counter * (s.root === 1 ? 23 : 11)),
    6,
    96,
  )
  const flee = clamp(
    Math.round(77 - gap * 11 + s.v.swift * 13 + (s.talent === 1 ? 14 : 0) + s.v.body / 4),
    15,
    98,
  )
  return {
    title: foe.name + ' · ' + elements[foe.element] + '系 · ' + realms[rank] + (rank ? '初期' : ''),
    strength,
    win,
    flee,
    rank,
  }
}
export function breakthrough(s: Life) {
  const v = s.v
  return clamp(
    Math.round(
      89 -
        v.realm * 7 +
        (v.wisdom - 55) * 0.29 +
        v.prep * 9 -
        (1 - v.hp / v.maxHp) * 38 -
        v.curse * 7 +
        (v.qi / threshold(s) - 1) * 50,
    ),
    5,
    96,
  )
}
