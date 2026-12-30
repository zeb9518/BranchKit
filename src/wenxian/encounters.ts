import { type Life, type Delta, type Quest, battle, clamp, threshold, ranks, tier } from './world.ts'
import { type Scene, event, option as o, result as r } from './story.ts'

const abandon = (text: string, delta: Delta = {}) => r(text, delta, { quest: '放弃' })
const fail = (text: string, delta: Delta) => r(text, delta, { quest: '失败' })
const done = (text: string, delta: Delta) => r(text, delta, { quest: '完成' })
export const strands: Record<
  Quest,
  { weight: number; requires: (s: Life) => boolean; nodes: ((s: Life) => Scene)[] }
> = {
  jade: {
    weight: 30,
    requires: ({ v }) => v.realm >= 2 || v.clue > 0,
    nodes: [
      (s) =>
        event('地摊残玉', 'market', '摊主把一块半月状的残玉当秤砣。玉上一线金光，随着你的呼吸明灭。', [
          s.v.clue
            ? o('拼合旧玉', '唤醒印记', r('两片断口严丝合缝。', { qi: 24 }))
            : o('买下残玉', '灵石 −8', r('握玉的掌心微微发热。', { clue: 1, qi: 18 }), {
                cost: { coin: 8 },
              }),
          o('放回摊上', '放弃传承', abandon('下次来时，摊子已经不见了。', { qi: 10 })),
        ]),
      (s) =>
        event(
          '掌中山河',
          'library',
          '残玉印在纸上，竟是座倒悬的山。最深处的石门旁，留着半枚指纹。',
          [
            o('逆读阵图', '失败则错过遗迹', r('那指纹正是开门的钥匙。', { wisdom: 5, qi: 32 }), {
              chance: clamp(s.v.wisdom + 24, 35, 94),
              bad: fail('墨迹在指下化成灰。', { qi: 8 }),
            }),
            o('请教守卷人', '多耗两年', r('老人倒转了灯盏，山门正对你的影子。', { age: 2, qi: 18 })),
          ],
          'villager',
        ),
      (s) =>
        event('倒悬天宫', 'ruins', '石门内，万盏长明灯只剩一盏未熄。你每靠近一步，脚下就有一道裂纹。', [
          o(
            '以身补阵',
            '失败气血 −40',
            done('万灯重燃。失传千年的心法在血脉里流转。', { art: 3, changed: 1, body: 9, qi: 68 }),
            { chance: s.root === 3 ? 95 : 78, bad: fail('封印破碎，你被卷入乱流。', { hp: -40 }) },
          ),
          o('携灯逃离', '放弃传承 · 得法宝', abandon('灯照亮了一条回去的路。', { gear: 1, qi: 16 })),
        ]),
    ],
  },
  foe: {
    weight: 25,
    requires: ({ v }) => v.rival < 0,
    nodes: [
      (s) =>
        event(
          '剑穗之约',
          'ring',
          '裴照把半截剑穗扔到你脚边。「你我之间，总得分个高低。」',
          [
            o(
              '接下战书',
              '切磋 · 败则气血 −18',
              r('他输了半招，却把你的剑路看了个仔细。', { rival: -1, record: 1, qi: 28 }),
              {
                chance: battle(s, 'rival').win,
                enemy: 'rival',
                bad: r('你败了一招。他约你下次再战。', { hp: -18, loss: 1, rival: -1 }),
              },
            ),
            o('一笑泯仇', '结束争端', abandon('你拿出一壶酒，他终于收剑。', { rival: 4, qi: 14 })),
          ],
          'rival',
        ),
      () =>
        event(
          '一剑两主',
          'portal',
          '秘境深处，你和裴照同时握住一把古剑。石台开始下沉。',
          [
            o('联手取剑', '缓和关系', r('两人同时松手，古剑才肯出鞘。', { rival: 2, art: 1, qi: 22 })),
            o(
              '抢先夺剑',
              '受伤 · 法宝 +1',
              r('你夺到剑，剑锋也划开了你的手。', { hp: -14, gear: 1, rival: -1, qi: 26 }),
            ),
          ],
          'rival',
        ),
      (s) =>
        event(
          '最后一约',
          'snow',
          '雪落了一夜。裴照在亭中温着两杯酒，一柄旧剑横在膝头。',
          [
            o(
              '比最后一剑',
              '败则气血 −45',
              done('裴照俯身拾起剑穗，从此不再争天下第一。', { record: 1, art: 2, qi: 52 }),
              {
                chance: battle(s, 'rival').win,
                enemy: 'rival',
                bad: fail('风雪停时，亭中只剩你一人。', { hp: -45, loss: 1 }),
              },
            ),
            o(
              '把剑换酒',
              '化敌为友',
              done('他递来酒杯，笑说已经等了太久。', { rival: 7, gear: 1, qi: 25 }),
            ),
          ],
          'rival',
        ),
    ],
  },
  dark: {
    weight: 20,
    requires: (s) => s.v.realm >= 2 && (s.v.forbidden > 0 || s.v.qi >= threshold(s) * 0.7),
    nodes: [
      () =>
        event(
          '黑袍赠法',
          'field',
          '「只借明日一寸光阴，换今日十年功力。」黑袍客连同自己的影子一起退进了夜色。',
          [
            o(
              '收下禁书',
              '魔气会阻碍破境',
              r('书中每一页都写着你的名字。', { forbidden: 1, curse: 1, qi: 38 }),
            ),
            o('一把火烧掉', '放弃禁术', abandon('火里传出一声叹息。', { prep: 1, qi: 15 })),
          ],
          'demon',
        ),
      () =>
        event(
          '借命灯',
          'cave',
          '灯芯是你的一根白发。每烧短半寸，丹田里便多出一股真气。',
          [
            o(
              '燃尽灯芯',
              '寿元 −45 · 可能寿尽',
              r('你在镜中看见了十年后的自己。', { life: -45, qi: 88, curse: 1 }),
            ),
            o(
              '净化灯火',
              '悟性 +6',
              r('灯火转青，你不再看见那道影子。', { wisdom: 6, curse: -1, qi: 23 }),
            ),
          ],
          'demon',
        ),
      (s) =>
        event(
          '镜中心魔',
          'field',
          '镜中人拔剑比你更快。它说，「我只做了你想做却不敢做的事。」',
          [
            o(
              '斩断心魔',
              '失败气血 −45',
              done('你放下剑，镜中人也消失了。', { curse: -s.v.curse, prep: 2, qi: 46 }),
              {
                chance: clamp(60 + s.v.wisdom / 3 - s.v.curse * 6, 30, 96) | 0,
                bad: fail('镜片划破心脉。', { hp: -45, curse: 1 }),
              },
            ),
            o('与它合一', '失败气血 −70', done('你们只剩下一道影子。', { curse: 1, art: 4, qi: 95 }), {
              chance: 65,
              bad: fail('影子挣脱了你的身体。', { hp: -70 }),
            }),
          ],
          'demon',
        ),
    ],
  },
  beast: {
    weight: 25,
    requires: ({ v }) => v.heal > 0 || v.life - v.age > 4,
    nodes: [
      () =>
        event(
          '林中幼兽',
          'forest',
          '雪白的幼狐被铜丝缠住了脚。你蹲下时，它忽然闭上了眼。',
          [
            o('替它敷药', '回春散 −1', r('它舔去你指间的药粉。', { luck: 9, qi: 15 }), {
              cost: { heal: 1 },
            }),
            o('守到伤愈', '多耗三年', r('三年后，你认得了林中每一种鸟鸣。', { age: 3, qi: 24 })),
            o('转身离开', '放弃契约', abandon('你听见一声细小的哀鸣。', { qi: 12 })),
          ],
          'fox',
        ),
      () =>
        event(
          '雪夜重逢',
          'snow',
          '漫天风雪里，一只白狐蹲在你当年落脚的石头上。它衔来一枚丹药。',
          [
            o('接下赠礼', '破境丹 +1', r('白狐绕着你转了三圈，足印化作一枚契印。', { pill: 1, qi: 22 })),
            o('放它归山', '放弃契约', abandon('你目送它回到群山深处。', { luck: 10, qi: 20 })),
          ],
          'fox',
        ),
      () =>
        event(
          '白霜之契',
          'pool',
          '「我有了名字，叫白霜。」水面的倒影抬起头，「你的路还很长，愿意带上我吗？」',
          [
            o(
              '以心血立契',
              '气血 −12 · 渡劫援助',
              done('两滴血化作一道温暖的印记。', { hp: -12, bond: 1, qi: 32 }),
            ),
            o(
              '以灵石结契',
              '灵石 −15 · 渡劫援助',
              done('白霜收好灵石，跳上你的肩。', { bond: 1, qi: 28 }),
              { cost: { coin: 15 } },
            ),
            o('各走各路', '放弃契约', abandon('白霜在水面轻点了一下，算作别过。', { qi: 16 })),
          ],
          'fox',
        ),
    ],
  },
}

export function promotion(s: Life) {
  const { rank, realm, merit, duel, master, wisdom } = s.v
  if (rank === 1 && merit >= 15 && (realm > 1 || (realm === 1 && tier(s) >= 1))) return 2
  if (rank === 2 && realm >= 2 && merit >= 40 && duel) return 3
  if (rank === 3 && (master >= 2 || wisdom >= 68 || s.root === 0)) return 4
  if (rank >= 3 && rank < 5 && realm >= 3 && merit >= 100) return 5
  return 0
}
export const meetings: Record<string, (s: Life) => Scene> = {
  promote: (s) =>
    event(
      '长阶授印',
      'gate',
      '掌门念到你的名字。石阶尽头，' + ranks[promotion(s)] + '的玉印已摆上香案。',
      [
        o(
          '应下考校',
          '晋升考核',
          r('三问三答，玉印入手。', { rank: promotion(s) - s.v.rank, qi: 27, fame: 2 }),
          {
            chance: clamp(62 + Math.floor(s.v.wisdom / 3) + s.v.master * 3, 45, 97),
            bad: r('最后一道心题，还需下山去解。', { merit: 12, qi: 15 }),
          },
        ),
        o('辞让一次', '静待下次机会', r('你回到自己最熟悉的院子里。', { master: 1, qi: 24 })),
      ],
      'master',
    ),
  garden: (s) =>
    event(
      '药园奇遇',
      'garden',
      '分给你照看的荒畦里，竟开出一朵只在月下吐蕊的花。',
      [
        o('交给丹房', '贡献 +24', r('管事看了一眼，亲自替你记功。', { merit: 24, coin: 12, qi: 16 })),
        o(
          '留下炼药',
          s.talent === 0 ? '药性敏锐 · 破境丹 +2' : '破境丹 +1',
          r('炉中结出丹丸。', { pill: s.talent === 0 ? 2 : 1, qi: 17 }),
        ),
        o('请师尊鉴定', '师恩 +1', r('云岫教你辨认叶脉中的行气法。', { master: 1, art: 1, qi: 20 })),
      ],
      'master',
    ),
  bully: (s) =>
    event(
      '月俸风波',
      'gate',
      '裴照拦在账房门口，说这一袋灵石本该给他。众弟子纷纷绕道。',
      [
        o(
          '拔剑论理',
          '败则气血 −26',
          r('他掷下钱袋，记住了你的剑。', { record: 1, rival: -2, coin: 17, qi: 26 }),
          {
            chance: battle(s, 'rival').win,
            enemy: 'rival',
            bad: r('你挨了一掌，钱袋也被拿走。', { loss: 1, hp: -26, rival: -1, coin: -9 }),
          },
        ),
        o(
          '请执事裁断',
          '贡献 +18',
          r('账本翻到了上一页。裴照红了耳根。', { merit: 18, rival: -1, qi: 15 }),
        ),
        o('分他一半', '灵石 −4', r('他悄悄塞回一本剑谱。', { coin: -4, rival: 2, art: 1, qi: 16 })),
      ],
      'rival',
    ),
  aid: () =>
    event(
      '同门求援',
      'path',
      '叶知微的纸鹤飞进窗来。她押运的灵草出了岔子，只剩一夜便要枯萎。',
      [
        o(
          '连夜护送',
          '贡献 +28',
          r('晨露落下时，最后一株灵草也种进了园里。', { merit: 28, friend: 2, qi: 20 }),
        ),
        o('收取酬劳', '灵石 +22', r('她郑重付清路费。', { coin: 22, merit: 14, qi: 17 })),
        o(
          '不理约定',
          '独自修炼 · 失信',
          r('你吹灭了灯。那只纸鹤再没飞来。', { debt: 1, friend: -2, qi: 30 }),
        ),
      ],
      'friend',
    ),
  crisis: () =>
    event('山门倾覆', 'field', '护山阵裂开一道缝，外院的孩子们还没有撤离。长老正独自守在阵前。', [
      o(
        '护卫山门',
        '气血 −30 · 贡献 +45',
        r('你用肩背撑起阵眼，守到援军归来。', { hp: -30, merit: 45, gear: 1, qi: 38 }),
      ),
      o('背弟子下山', '声望 +4', r('孩子们记住了你的背影。', { fame: 4, merit: 22, qi: 20 })),
      o('趁乱退宗', '保留随身财物', r('你将令牌放在山门前。', { debt: 1, qi: 16 }), { leave: true }),
    ]),
  elderDuty: () =>
    event('执掌山门', 'gate', '今年来测灵的最后一个孩子，五盏灯只亮起微弱的一点。', [
      o('破例收徒', '声望 +5', r('你在那孩子身上看见了故人。', { fame: 5, qi: 26 })),
      o('赠他一卷书', '机缘 +10', r('他朝你行礼，抱书下山。', { luck: 10, qi: 30 })),
    ]),
  leave: () =>
    event('交还令牌', 'gate', '守门弟子接过令牌。「师兄，这次当真不回来了？」', [
      o('辞别宗门', '转为散修 · 停发月俸', r('藏经阁的书留在山上，学会的东西随你同行。', { qi: 16 }), {
        leave: true,
      }),
      o('留下传剑', '贡献 +20', r('你回身，教他平生第一剑。', { merit: 20, qi: 21 })),
    ]),
  invite: () =>
    event(
      '客卿之邀',
      'town',
      '玄水宗破例递来一张名帖。名帖上说，这一次只问道心，不验五行。',
      [
        o('接受特招', '玄水宗 · 外门', r('你从侧门进山，领到一块新牌。', { qi: 16 }), { join: 2 }),
        o('婉言谢绝', '保留散修身份', r('你在名帖背后写了一首辞山诗。', { qi: 21, luck: 6 })),
      ],
      'master',
    ),
  bounty: () =>
    event(
      '城头悬赏',
      'town',
      '官道断了三日。有人重金悬赏，求一位能把药送去山村的修士。',
      [
        o(
          '独自护送',
          '失手气血 −27',
          r('村里人凑足了酬金，还送你一味药。', { coin: 35, heal: 1, qi: 30 }),
          { chance: 80, bad: r('山路塌陷，你跌进了溪里。', { hp: -27 }) },
        ),
        o('与人同行', '灵石 +16', r('一路上结识了药师叶知微。', { coin: 16, friend: 2, qi: 18 })),
      ],
      'friend',
    ),
  conflict: () =>
    event(
      '坊市争宝',
      'market',
      '你和一个红衣剑客同时拿起一卷禁书。摊主笑吟吟地望向价签。',
      [
        o(
          '抢先出价',
          '灵石 −8 · 结怨',
          r('红衣人报上姓名，「裴照。后会有期。」', { rival: -2, forbidden: 1, qi: 32 }),
          { cost: { coin: 8 } },
        ),
        o('两人共读', '结交裴照', r('你们从日暮读到天明。', { rival: 2, wisdom: 5, qi: 19 })),
      ],
      'rival',
    ),
  letter: () =>
    event(
      '故乡来信',
      'village',
      '信笺背面画了半幅行气图。当年许翁没来得及教你的，原来还有最后一笔。',
      [
        o('补全旧图', '功法 +1', r('离乡时的困惑，如今已有答案。', { art: 1, qi: 30 })),
        o('托人捎药', '乡情 +2', r('来年春天，村口多了一座小药庐。', { villager: 2, fame: 3, qi: 18 })),
      ],
      'villager',
    ),
  friend: () =>
    event(
      '灯河夜话',
      'town',
      '叶知微从桥上朝你招手。满河莲灯，有一盏写着你的名字。',
      [
        o('愿结为道侣', '结下羁绊', r('你们并肩走过千盏灯火。', { friend: 4, pill: 1, qi: 25 })),
        o('把酒话别', '互赠平安符', r('河灯散去，你们各自远行。', { gear: 1, qi: 21 })),
      ],
      'friend',
    ),
  teach: () =>
    event(
      '长老考察',
      'library',
      '云岫指着空白的一页问，「这上面，写的是什么？」',
      [
        o(
          '坦言不知',
          '师恩 +2',
          r('「不知，便还有得学。」她借你一枚藏书令。', { master: 2, merit: 16, qi: 21 }),
        ),
        o('以指为笔', '悟性 +5', r('你写下自己悟出的第一句口诀。', { wisdom: 5, merit: 12, qi: 26 })),
      ],
      'master',
    ),
  archive: () =>
    event('阁上禁卷', 'library', '顶楼的锁已替你打开。两卷竹简一明一暗，只能带走一卷。', [
      o('读向阳一卷', '功法 +1', r('书页化光，没入眉心。', { art: 1, merit: 18, qi: 27 })),
      o('取背阴一卷', '解锁禁术机缘', r('有一行字，只有合上书才看得见。', { forbidden: 1, qi: 36 })),
    ]),
}
