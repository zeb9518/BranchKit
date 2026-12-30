import { layout, type Block, type Project, type Port } from '../domain/graph.ts'
import {
  type Life,
  type Delta,
  type Stat,
  type Place,
  type Ending,
  type Quest,
  birth,
  cast,
  places,
  roots,
  stats,
  realms,
  endings,
  sects,
  ranks,
  elements,
} from './world.ts'
import { type Scene, type Outcome, option, result, event, costs } from './story.ts'
import { scene, treasures } from './game.ts'
import { strands } from './encounters.ts'

// A finite campaign for unmodified BranchKit Studio v1. Unroll the encounter pool
// into chapters, sharing the scripts but keeping graph choices and effects editable.
export function campaign() {
  const p: Project = {
    id: 'wenxian-v01',
    name: '凡人问仙 · V0.1',
    genre: '修仙选择',
    variables: [],
    nodes: [],
  }
  const s: Life = birth(35)
  Object.assign(s.v, { wisdom: 60, luck: 72, body: 15, hp: 100, maxHp: 100 })
  s.affinity = [26, 48, 35, 72, 65]
  s.root = 3
  const initial = { ...s.v }
  const affinityIds = ['metal', 'wood', 'water', 'fire', 'earth']
  const affinitySets = [[0, 0, 0, 96, 0], [0, 0, 82, 0, 0], [55, 72, 68, 0, 0], s.affinity]
  let stage = '卷一 · 出村问道',
    num = 0
  const makeId = () => 'wx_' + ++num
  const edge = (to: string, label = '继续', probability?: number): Port => ({
    id: makeId(),
    to,
    label,
    ...(probability !== undefined ? { probability } : {}),
  })
  function node(
    id: string,
    kind: Block['kind'],
    title: string,
    ports: Port[],
    extra: Partial<Block> = {},
  ) {
    p.nodes.push({
      id,
      kind,
      title,
      text: '',
      ports,
      stage,
      position: { x: 0, y: 0 },
      variable: '',
      op: '≥',
      value: 0,
      ...extra,
    })
    return id
  }
  function test(id: string, key: Stat, value: number, yes: string, no: string) {
    return node(id, 'condition', stats[key] + ' ≥ ' + value, [edge(yes, '满足'), edge(no, '不满足')], {
      variable: key,
      value,
    })
  }
  function change(delta: Delta, to: string) {
    for (const [k, v] of Object.entries(delta).reverse() as [Stat, number][]) {
      if (!v) continue
      to = node(makeId(), 'effect', stats[k] + (v > 0 ? '+' : '') + v, [edge(to)], {
        variable: k,
        op: '+=',
        value: v,
      })
    }
    return to
  }
  function art(place: Place) {
    return places[place] + ' · 青绿水墨，金色天光，朱红点景'
  }
  function tell(title: string, text: string, place: Place, to: string) {
    return node(makeId(), 'story', title, [edge(to)], {
      text,
      visual: art(place),
      timing: { mode: 'manual' },
    })
  }
  function card(
    id: string,
    source: string | Scene,
    next: string,
    overrides: Record<number, string> = {},
  ) {
    s.event = typeof source === 'string' ? source : id
    const c = typeof source === 'string' ? scene(s) : source
    const ports = c.options.map((opt, i) => {
      function outcome(out: Outcome) {
        const delta = { ...out.delta }
        for (const [key, n] of costs(opt)) delta[key] = (delta[key] ?? 0) - n
        const damage = delta.hp ?? 0
        let target =
          out.end ??
          (out.quest === '放弃' || out.quest === '失败'
            ? 'afterQuest'
            : out.next === 'pursuit'
              ? 'pursuit'
              : next)
        if (damage < 0 && !out.end) target = test(makeId(), 'hp', 1, target, 'slain')
        return change(delta, tell(c.title + ' · ' + opt.label, out.text, c.place, target))
      }
      let target = overrides[i]
      if (!target) {
        target = outcome(opt.good)
        if (opt.bad)
          target = node(makeId(), 'random', opt.label, [
            edge(target, '成功', opt.chance),
            edge(outcome(opt.bad), '失手'),
          ])
      }
      const label = opt.label + (opt.bad ? ' · ' + opt.chance + '%' : '')
      const port = edge(target, label)
      const rules = costs(opt).map(([variable, value]) => ({ variable, value, op: '≥' as const }))
      if (rules.length) port.condition = { match: 'all', rules, unmet: 'disable' }
      return port
    })
    node(id, 'choice', c.title, ports, {
      text: c.text,
      visual: art(c.place),
      speaker: c.person ? cast[c.person] : undefined,
    })
  }
  function checkpoint(id: string, level: number, to: string) {
    const title = '冲关 · ' + realms[level]
    const failure = tell(
      '气机逆行',
      '经脉灼痛，你被迫散去半身真气。幸而尚有退路。',
      'cave',
      test(makeId(), 'hp', 1, to, 'slain'),
    )
    const success = change(
      { realm: 1, hp: 12 },
      tell('灵台清明', '一道清气直冲天灵。这道关，你过了。', 'cave', to),
    )
    const attempt = (n: number) =>
      node(makeId(), 'random', title, [
        edge(success, '突破', n),
        edge(change({ hp: -25 }, failure), '受伤'),
      ])
    const pill = edge(change({ pill: -1 }, attempt(98)), '服丹冲关 · 98%')
    pill.condition = { variable: 'pill', op: '≥', value: 1, unmet: 'disable' }
    node(
      id,
      'choice',
      title,
      [
        edge(attempt(100 - level * 5), '独自叩关 · ' + (100 - level * 5) + '%'),
        pill,
        edge('retreat', '归隐红尘'),
      ],
      {
        text: '你已走到第' + level + '道关口。若是失手，气血将损去 25 点，此后仍可继续修行。',
        visual: art('cave'),
      },
    )
  }
  node('start', 'start', '凡人问仙', [edge('test')])
  card(
    'test',
    event(
      '山村测灵',
      'village',
      '山外来的道人把一方石盘放在村口。「伸手。无论几盏灯亮，都能走这条路。」',
      [option('伸手测灵', '', result('手心微热。')), option('先问仙途', '', result('道人莞尔。'))],
      'villager',
    ),
    'root',
    { 0: change({ qi: 3 }, 'root'), 1: change({ wisdom: 3 }, 'root') },
  )
  node(
    'root',
    'random',
    '石上显灵',
    roots.map((root, i) => {
      let to = change([{ qi: 10 }, { art: 1 }, { wisdom: 6 }, { luck: 15, clue: 1 }][i], 'page')
      const affinity = affinitySets[i]
      for (const [j, value] of affinity.entries()) {
        if (value)
          to = node(makeId(), 'effect', elements[j] + '亲和 ' + value, [edge(to)], {
            variable: affinityIds[j],
            op: '=',
            value,
          })
      }
      const details = affinity.map((v, j) => elements[j] + v).join('、')
      return edge(
        tell(
          root.name,
          '测得' + root.name + '。' + root.trait + '。五行亲和为' + details + '。',
          'village',
          to,
        ),
        root.name,
        root.weight,
      )
    }),
  )
  card('page', 'page', 'hurt')
  card('hurt', 'hurt', 'school')
  stage = '卷二 · 择师入道'
  const exam = (i: number, backup = false) => {
    const a = sects[i]
    const branches = a.odds.map((chance, k) => {
      const rank = [0, 1, 2, 4][k]
      const to = k
        ? tell(
            a.name + ' · ' + ranks[rank],
            '你领到入门令牌与第一份俸禄。境界依旧是凡人。',
            'gate',
            change({ sect: i + 1, rank, coin: rank * 5, art: 1 }, 'apprentice'),
          )
        : backup
          ? 'wander'
          : i === 3
            ? 'retryOther'
            : 'retry'
      return edge(to, k ? ranks[rank] : '落选', chance)
    })
    return node(makeId(), 'random', a.name + '考核', branches)
  }
  const offer = (i: number, backup = false) => {
    const a = sects[i]
    const port = edge(exam(i, backup), a.name + ' · 录取 ' + (100 - a.odds[0]) + '%')
    port.condition = {
      match: 'any',
      rules: a.aff.map((j) => ({ variable: affinityIds[j], op: '≥', value: a.need })),
      unmet: 'disable',
    }
    return port
  }
  const offers = sects.map((_, i) => offer(i))
  node('school', 'choice', '招新大会', [...offers, edge('wander', '不拜师，自行修行')], {
    text: '四方山门齐开。门内有定期供奉，门外也有自在天地。这一世，你往哪里去？',
    visual: art('gate'),
    speaker: cast.master,
  })
  node('retry', 'choice', '名落孙山', [offer(3, true), edge('wander', '做个散修')], {
    text: '日落之前，你还有一次投帖的机会。',
    visual: art('gate'),
  })
  node(
    'retryOther',
    'choice',
    '另择山门',
    [offer(0, true), offer(1, true), offer(2, true), edge('wander', '做个散修')],
    { text: '百川门退回了你的名帖，还能另试一家。', visual: art('gate') },
  )
  node('wander', 'story', '天涯独行', [edge(change({ coin: 14 }, 'meditate'))], {
    text: '你收起行囊，往坊市走去。',
    visual: art('town'),
    timing: { mode: 'manual' },
  })
  test('apprentice', 'elder', 1, 'reunion', 'meditate')
  card('reunion', 'reunion', 'meditate', {
    0: node(makeId(), 'effect', '长老收为亲传', [edge(change({ master: 2, qi: 22 }, 'meditate'))], {
      variable: 'rank',
      op: '=',
      value: 4,
    }),
  })
  card('meditate', 'meditate', 'first')
  checkpoint('first', 1, 'route')
  stage = '卷三 · 宗门与江湖'
  s.v.realm = 1
  test('route', 'sect', 1, 'garden', 'bounty')
  card('garden', 'garden', 'duel')
  card('duel', 'duel', 'chest')
  card('bounty', 'bounty', 'conflict')
  card('conflict', 'conflict', 'chest')
  const box = node(
    'treasure',
    'random',
    '机缘宝匣',
    treasures.map((t, i) =>
      edge(
        change(t.delta, tell('宝匣开封', t.text, 'market', 'road')),
        ['修为丹', '功法', '上品丹', '洗髓珠'][i],
        [60, 25, 10, 5][i],
      ),
    ),
  )
  card('chest', 'chest', 'road', { 0: change({ coin: -10 }, box) })
  card('road', 'robber', 'rest')
  card('pursuit', 'pursuit', 'rest')
  card('rest', 'rest', 'second')
  checkpoint('second', 2, 'spring')
  stage = '卷四 · 秘境因果'
  s.v.realm = 2
  card('spring', 'spring', 'portal')
  card('portal', 'portal', 'threads')
  node('threads', 'random', '四段因缘', [
    edge('jadeCheck', '残玉', 30),
    edge('foeCheck', '宿敌', 25),
    edge('darkCheck', '心魔', 20),
    edge('beast-0', '幼兽', 25),
  ])
  test('jadeCheck', 'realm', 2, 'jade-0', 'jadeItem')
  test('jadeItem', 'clue', 1, 'jade-0', 'beast-0')
  test('foeCheck', 'rival', 0, 'beast-0', 'foe-0')
  test('darkCheck', 'realm', 2, 'dark-0', 'beast-0')
  for (const key of Object.keys(strands) as Quest[]) {
    strands[key].nodes.forEach((_, i) =>
      card(key + '-' + i, key + '-' + i, i === 2 ? 'afterQuest' : key + '-' + (i + 1)),
    )
  }
  stage = '卷五 · 金丹问心'
  checkpoint('afterQuest', 3, 'later')
  s.v.realm = 3
  test('later', 'sect', 1, 'aid', 'hermit')
  card('aid', 'aid', 'crisis')
  card('crisis', 'crisis', 'auction', {
    2: node(makeId(), 'effect', '退宗为散修', [edge('auction')], {
      variable: 'sect',
      op: '=',
      value: 0,
    }),
  })
  card('hermit', 'jackal', 'auctionSolo', { 1: change({ swift: 1 }, 'auctionSolo') })
  card('auctionSolo', 'study', 'auction')
  card('auction', 'auction', 'fourth')
  checkpoint('fourth', 4, 'shade')
  s.v.realm = 4
  card('shade', 'shade', 'practice', { 1: change({ swift: 1 }, 'practice') })
  card('practice', 'study', 'fifth')
  checkpoint('fifth', 5, 'sixthStudy')
  stage = '卷六 · 天门一线'
  s.v.realm = 5
  card('sixthStudy', 'study', 'sixth')
  checkpoint('sixth', 6, 'check')
  test('check', 'realm', 6, 'ready', 'age')
  test('ready', 'qi', 220, 'thunder', 'age')
  node(
    'age',
    'choice',
    '寿元将尽',
    [edge('legacy', '传下衣钵'), edge('exhausted', '闭关至最后一刻'), edge('retreat', '归隐山村')],
    { text: '天门尚隔一线。旧日山村已不可辨，今日的你，要将余生留给谁？', visual: art('snow') },
  )
  s.v.realm = 6
  card('thunder', 'thunder', 'ascended')
  for (const id of Object.keys(endings) as Ending[]) {
    const [title, text] = endings[id]
    node(id, 'end', title, [], {
      text,
      visual: art(
        id === 'ascended'
          ? 'heaven'
          : id === 'failed'
            ? 'thunder'
            : id === 'slain'
              ? 'field'
              : 'village',
      ),
    })
  }
  const vars = new Set(p.nodes.map((n) => n.variable))
  p.variables = (Object.keys(stats) as Stat[])
    .filter((k) => vars.has(k))
    .map((id) => ({ id, name: stats[id], value: initial[id] }))
  p.variables.push(...affinityIds.map((id, i) => ({ id, name: elements[i] + '亲和', value: 0 })))
  layout(p)
  return p
}
