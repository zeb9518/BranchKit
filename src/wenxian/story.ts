import {
  type Life,
  type Delta,
  type Ending,
  type Enemy,
  type Person,
  type Place,
  type Quest,
  type Stat,
  admission,
  battle,
  breakthrough,
  chestOdds,
  clamp,
  origins,
  realms,
  roots,
  sects,
  talents,
  threshold,
} from './world.ts'

export type Outcome = {
  text: string
  delta: Delta
  end?: Ending
  next?: string
  quest?: '放弃' | '失败' | '完成'
}
export type Option = {
  label: string
  hint: string
  good: Outcome
  bad?: Outcome
  chance?: number
  cost?: Delta
  locked?: string
  exam?: number
  enemy?: Enemy
  chest?: boolean
  ascend?: boolean
  leave?: boolean
  join?: number
}
export type Scene = {
  title: string
  place: Place
  text: string
  options: Option[]
  person?: Person
  quest?: Quest
  detail?: string
}
export const result = (text: string, delta: Delta = {}, extra: Partial<Outcome> = {}): Outcome => ({
  text,
  delta,
  ...extra,
})
export const option = (
  label: string,
  hint: string,
  good: Outcome,
  extra: Partial<Option> = {},
): Option => ({ label, hint, good, ...extra })
export const event = (
  title: string,
  place: Place,
  text: string,
  options: Option[],
  person?: Person,
): Scene => ({ title, place, text, options, person })
const r = result,
  o = option
export function costs(opt: Option) {
  return Object.entries(opt.cost ?? {}) as [Stat, number][]
}
export function school(s: Life): Scene {
  const options = sects.map((a, i) => {
    const { odds, allowed, need, affinity } = admission(s, i)
    const chance = Number((100 - odds[0]).toFixed(2))
    return o(a.name, a.grade + ' · ' + need + '（现有 ' + affinity + '）', r('登台试灵'), {
      exam: i + 1,
      chance,
      locked: !allowed ? '亲和不足' : s.rejected === i + 1 ? '已落选' : undefined,
    })
  })
  options.push(
    o(
      '不拜师，自行修行',
      '散修 · 自由历练',
      r('你把空白的名帖折成纸舟，看它漂出山门。', { qi: 8, coin: 8 }),
    ),
  )
  return event(
    s.rejected ? '另择山门' : '招新大会',
    'gate',
    s.rejected
      ? '日影将西，尚可再投一次名帖。若再落选，便以散修之身行走江湖。'
      : '四盏引魂灯，映出四家山门。灯前验五行，灯后试心性。你要把名帖递给谁？',
    options,
    'master',
  )
}
function combat(s: Life, key: Enemy): Scene {
  const { title, strength, win, flee, rank } = battle(s, key)
  const duel = key === 'rival',
    higher = rank > s.v.realm
  const damage = duel ? 24 : key === 'shade' ? 84 : 52
  const text = {
    robber: '斗笠下伸出一只手，截住你的剑。「留下买路钱，山下还有好日子过。」',
    shade: '千年前埋进沙里的魔头睁开双眼。万柄残剑齐齐指向身后的城池。',
    jackal: '萤火一齐熄了。林尽头，一头山魈正叼着驼队失踪的货囊。',
    rival: '「上回是我轻敌。」裴照解下剑穗，系在擂台上。你们之间只隔三步。',
  }[key]
  const retreat = o(
    '施展遁术',
    '脱身 · 失败受伤遭追击',
    r('你踏过一片落叶，转眼已在十里之外。', { qi: 10 }),
    { chance: flee, bad: r('衣角被钉在树上，追兵已至。', { hp: -23, coin: -5 }, { next: 'pursuit' }) },
  )
  return {
    ...event(
      { robber: '筑基劫修', shade: '万剑伏魔', jackal: '林中赤影', rival: '宗门大比' }[key],
      duel ? 'ring' : key === 'shade' ? 'field' : key === 'jackal' ? 'forest' : 'path',
      text,
      [
        o(
          duel ? '正面比试' : higher ? '越级迎战' : '拔剑迎战',
          '胜算 · 败则气血 −' + damage,
          r(higher ? '你故意露出破绽，剑尖却抢先半寸。越级反杀！' : '最后一剑，台下再无声息。', {
            qi: higher ? 52 : 33,
            coin: 21,
            record: 1,
            ...(higher ? { upset: 1 } : {}),
            ...(duel ? { duel: 1, merit: 30, rival: -1 } : {}),
            ...(key === 'shade' ? { lord: 1 } : {}),
          }),
          {
            enemy: key,
            chance: win,
            bad: r('剑锋震裂，逆行的真气重创了你。', {
              hp: -damage,
              loss: 1,
              ...(duel ? { duel: 1, rival: -1, merit: 12 } : {}),
            }),
          },
        ),
        duel
          ? o(
              '以阵破剑',
              '胜算 · 败则气血 −12',
              r('你踩过的每一步都是阵眼。', { qi: 22, duel: 1, rival: -1, merit: 24, record: 1 }),
              {
                chance: clamp(s.v.wisdom + 8, 25, 90),
                enemy: key,
                bad: r('裴照先一步看破了阵眼。', { hp: -12, loss: 1, duel: 1, merit: 10 }),
              },
            )
          : retreat,
        duel
          ? o(
              '主动弃赛',
              '留力 · 贡献 +6',
              r('你收剑拱手，裴照倒有些失落。', { duel: 1, merit: 6, rival: 1, qi: 10 }),
            )
          : key === 'shade'
            ? o('守住城门', '声望 +3', r('天明时，最后一个孩子也进了城。', { fame: 3, qi: 14 }))
            : o('舍财消灾', '灵石 −12', r('钱袋抛向崖外，你趁隙过关。', { qi: 6 }), {
                cost: { coin: 12 },
              }),
      ],
      key === 'robber' ? 'robber' : duel ? 'rival' : key === 'shade' ? 'demon' : undefined,
    ),
    detail: title + ' · 战力 ' + strength,
  }
}
export function breakScene(s: Life, urgent = false): Scene {
  const v = s.v,
    name = realms[v.realm + 1],
    chance = breakthrough(s)
  const attempt = (label: string, add: number, cost: Delta, hint: string) =>
    o(label, hint, r('周身窍穴次第亮起，你终于踏入' + name + '。', { realm: 1 }), {
      cost,
      chance: clamp(chance + add, 3, 99),
      bad: r('最后一口气没能守住。经脉寸断，丹田从头聚气。', {
        qi: -Math.ceil(threshold(s) * 0.32),
        hp: -30,
        life: -5,
        prep: 1,
      }),
    })
  if (urgent)
    return event(
      '寿元将尽',
      'snow',
      '鬓角已白。炉中最后一味药，够你续一段寿，也够点一盏燃命灯。',
      [
        o('寻续命芝', '延寿 · 失手可能寿尽', r('一株紫芝生在背阴处。', { life: 90, qi: 24 }), {
          chance: 72,
          bad: r('山空雪满，药篓轻得像一声叹息。', { age: 25 }),
        }),
        attempt('借禁术破境', -5, {}, '失败会重伤折寿'),
        o('解剑归乡', '归隐红尘', r('你卖了丹炉，换一张回乡的船票。', {}, { end: 'retreat' })),
      ],
      'villager',
    )
  return event(
    name + '瓶颈',
    'cave',
    '丹田气满，石壁上的水滴悬在半空。再行一个周天，便是' +
      name +
      '。若真气逆行，将损失修为、30 气血与 5 年寿元。',
    [
      attempt('运气破境', 0, {}, '顺势冲关'),
      attempt('服丹破境', 17, { pill: 1 }, '破境丹 −1'),
      o(
        '稳固根基',
        '下次胜算提高 · 气血 +24',
        r('你没有急着叩关。石上那滴水，终于落地。', { prep: 1, hp: 24 }),
      ),
    ],
  )
}
export const stories: Record<string, (s: Life) => Scene> = {
  test: (s) =>
    event(
      '山村测灵',
      'village',
      origins[s.origin][1] + ' 村口的石盘忽然嗡鸣。',
      [
        o(
          '伸手测灵',
          '感应天地灵气',
          r(
            '石上浮现「' + roots[s.root].name + '」。你天生' + talents[s.talent].name + '。',
            { qi: 3 },
            { next: 'page' },
          ),
        ),
        o(
          '先向道人请教',
          '问清来意再测灵',
          r(
            '「山外还有山。」你将手按上石盘，是' +
              roots[s.root].name +
              '，天生' +
              talents[s.talent].name +
              '。',
            { wisdom: 3 },
            { next: 'page' },
          ),
        ),
      ],
      'villager',
    ),
  page: (s) =>
    event(
      '残页之谜',
      'bamboo',
      '许翁从石盘底下揭出一页无名吐纳法。末行被水洇开了，只剩一句「气沉如……」。',
      [
        o('独自推演', '悟性判定', r('如石？如水？你忽然想起那片托起人的竹叶。', { qi: 18, art: 1 }), {
          chance: clamp(s.v.wisdom + 12, 20, 95),
          bad: r('你试了半夜，勉强读懂头两句。', { qi: 5 }),
        }),
        o('请许翁掌眼', '结下乡情', r('他把纸反过来。背面另有半部行气图。', { qi: 10, villager: 1 })),
        o('任它随风去', '机缘 +10', r('纸页被风卷走，露出一小块残玉。', { clue: 1, luck: 10 })),
      ],
      'villager',
    ),
  hurt: () =>
    event(
      '路遇伤者',
      'path',
      '山道上，一位白发老者跌坐路旁，袖口洇着血。远处招新的钟声已经响过两遍。',
      [
        o(
          '替他包扎',
          '耗时一年 · 结缘',
          r('老者道了声谢，记下了你的名字。', { elder: 2, age: 1, qi: 7 }),
        ),
        o('收钱带路', '灵石 +12', r('老人拄杖同行，进城时付清了脚钱。', { coin: 12, elder: -1 })),
        o('绕道赴会', '修为 +9', r('你赶在日落前到了山下，独自温习吐纳。', { qi: 9 })),
      ],
      'elder',
    ),
  school,
  reunion: () =>
    event(
      '旧日因果',
      'gate',
      '「那日山道上的伤，你还记得么？」白发老者佩着长老玉印，向你留出身侧的蒲团。',
      [
        o('拜入座下', '升为亲传', r('沈鹤年将一盏本命灯递给你。', { master: 2, qi: 22, art: 1 })),
        o('只叙旧情', '破境丹 +1', r('他赠你一瓶丹，笑说这回扯平了。', { pill: 1, qi: 14 })),
      ],
      'elder',
    ),
  meditate: () =>
    event('深夜闭关', 'room', '月光挪过蒲团。窗外忽有剑啸，案上一炉灵药正冒着热气。', [
      o('静坐吐纳', '修为 +22', r('天光乍现，一口清气落入丹田。', { qi: 22, hp: 9 })),
      o('借药行气', '回春散 −1 · 修为 +38', r('余温穿过经脉，你将药力尽数化开。', { qi: 38 }), {
        cost: { heal: 1 },
      }),
      o('循声出门', '机缘 +7', r('谁也没看见，只有一行剑痕留在竹上。', { qi: 16, luck: 7 })),
    ]),
  auction: () =>
    event('坊市拍卖', 'market', '铜锣响过三声。压轴的两件拍品，一件能助人破境，一件能保人性命。', [
      o('拍下破境丹', '灵石 −15', r('丹上有一道天然云纹。', { pill: 1, qi: 12 }), {
        cost: { coin: 15 },
      }),
      o('购入踏风诀', '灵石 −10 · 遁术 +1', r('归途踏水，不湿鞋袜。', { swift: 1, qi: 14 }), {
        cost: { coin: 10 },
      }),
      o('卖掉沿途所获', '灵石 +18', r('行囊轻了，钱袋重了。', { coin: 18, qi: 8 })),
    ]),
  chest: (s) => ({
    ...event('机缘宝匣', 'market', '摊主揭开一角锦缎。匣中宝物只凭缘分，丹药最多助你抵达本境瓶颈。', [
      o('开启宝匣', '灵石 −10 · 占一轮', r('匣中光华流转。'), { cost: { coin: 10 }, chest: true }),
      o('换一瓶回春散', '灵石 −6', r('丹香入鼻，旧伤渐愈。', { heal: 1, hp: 15, qi: 8 }), {
        cost: { coin: 6 },
      }),
      o('替摊主抄书', '灵石 +10', r('一夜抄完，你也记住了几句。', { coin: 10, qi: 12 })),
    ]),
    detail: ['修为丹', '契合功法', '上品丹', '洗髓珠']
      .map((t, i) => t + ' ' + chestOdds(s)[i] + '%')
      .join(' · '),
  }),
  portal: (s) =>
    event('秘境门前', 'portal', '石门只有一道缝，里面传来潮水的声音。和你同行的七人，已有三人拔了剑。', [
      o(
        '挤入核心',
        '失手气血 −40',
        r('海水朝两边分开，你拾起一卷前人心法。', { qi: 50, art: 1, clue: 1 }),
        {
          chance: clamp(40 + s.v.body + 3 * s.v.gear, 25, 88),
          bad: r('门内海潮倒卷，你被拍回岸边。', { hp: -40, forbidden: 1 }),
        },
      ),
      o('搜寻外围', '灵石 +12', r('你在浅滩拾得散落的灵石。', { qi: 17, coin: 12 })),
      o('原路返回', '气血 +30', r('人群散去后，海潮还在耳畔。', { hp: 30, qi: 9 })),
    ]),
  spring: (s) =>
    event('冷泉洗髓', 'pool', '泉底的白石上有一行细字，「入水如削骨，出水似新生」。', [
      o(
        '只身入泉',
        '失败气血 −45',
        r('寒气透骨，堵塞的经脉豁然贯通。', { body: 10, changed: 1, qi: 44 }),
        {
          chance: clamp(40 + s.v.body + (s.root === 3 ? 15 : 0), 30, 95),
          bad: r('寒毒入体，你几乎爬不上岸。', { hp: -45 }),
        },
      ),
      o(
        '服药护体',
        '回春散 −1 · 失败气血 −20',
        r('经脉间浮起一线金光。', { body: 7, changed: 1, qi: 38 }),
        { cost: { heal: 1 }, chance: 87, bad: r('药力耗尽，所幸全身而退。', { hp: -20 }) },
      ),
      o('取水炼药', '回春散 +1', r('一瓶泉水换得回春散。', { heal: 1, qi: 14 })),
    ]),
  robber: (s) => combat(s, 'robber'),
  shade: (s) => combat(s, 'shade'),
  jackal: (s) => combat(s, 'jackal'),
  duel: (s) => combat(s, 'rival'),
  pursuit: () =>
    event('穷追不舍', 'bamboo', '头顶的竹叶一片片落下，你听见弓弦又一次绷紧。', [
      o('借竹影藏身', '失败气血 −36', r('追兵踏过你头顶的竹枝，一路远去。', { qi: 22 }), {
        chance: 72,
        bad: r('箭矢钉穿了肩胛。', { hp: -36, loss: 1 }),
      }),
      o(
        '舍弃行囊',
        '失去 20 灵石，至多扣光',
        r('身后的人扑向钱袋。你没有回头。', { coin: -20, qi: 10 }),
      ),
    ]),
  rest: () =>
    event('松下小憩', 'bamboo', '山风过处，一盏松针茶正好入口。', [
      o('枕石而眠', '气血 +40', r('梦中回到了村口的柳树下。', { hp: 40, qi: 12 })),
      o('煎服回春散', '回春散 −1 · 气血 +80', r('热意驱散了经脉中的淤寒。', { hp: 80, qi: 20 }), {
        cost: { heal: 1 },
      }),
    ]),
  break: (s) => breakScene(s),
  age: (s) => breakScene(s, true),
  thunder: (s) => {
    const v = s.v,
      base = Math.round(
        18 +
          v.wisdom * 0.24 +
          v.bond * 12 +
          v.art * 3 +
          v.prep * 3 +
          (v.hp / v.maxHp) * 10 -
          v.curse * 8,
      )
    const cross = (label: string, hint: string, boost: number, cost: Delta = {}, locked?: string) =>
      o(
        label,
        hint,
        r('你伸手接住了最后一道雷。掌心里，竟是一片故乡的竹叶。', { realm: 1 }, { end: 'ascended' }),
        {
          ascend: true,
          locked,
          cost,
          chance: clamp(base + boost, 5, 95),
          bad: r('第九道雷劈开护体灵光，你在天门前止步。', {}, { end: 'failed' }),
        },
      )
    return event(
      '天道雷劫',
      'thunder',
      '九重天门一齐洞开。此去再无退路，劫败则身陨。' + (v.bond ? '白霜跃上肩头，愿分担一道雷。' : ''),
      [
        cross('祭出法宝', '护身法宝 −1', 18, { gear: 1 }),
        cross(
          '求同道结阵',
          '须有一位知交',
          14,
          {},
          Math.max(v.master, v.friend, v.rival, v.elder) < 2 ? '尚无知交' : undefined,
        ),
        cross('只身渡劫', '以身问天', 0),
      ],
    )
  },
}
