import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, advance, validate } from '../src/domain/graph.ts'
import { choiceState } from '../src/domain/choices.ts'
import { parseFile, toFile } from '../src/domain/projectFile.ts'
import { campaign } from '../src/wenxian/project.ts'
import { act, choose, eligible, honors, retire, scene, opportunity } from '../src/wenxian/game.ts'
import {
  admission,
  birth,
  chestOdds,
  limit,
  threshold,
  roll,
  roots,
  draw,
  battle,
  breakthrough,
} from '../src/wenxian/world.ts'
import { run, replay } from '../server/wenxian/simulate.ts'

test('凡人问仙 · 原版 v1 文件往返，按无环连线可到达六类结局', () => {
  const p = parseFile(JSON.parse(JSON.stringify(toFile(campaign()))))
  assert.deepEqual(validate(p), [])
  assert.equal(new Set(p.nodes.map((n) => n.stage)).size, 6)
  const seen = new Set<string>()
  for (let seed = 1; seed <= 240; seed++) {
    const rng = { rng: seed }
    let step = initial(p)
    for (let n = 0; n < p.nodes.length; n++) {
      const node = p.nodes.find((x) => x.id === step.id)!
      if (node.kind === 'end') {
        seen.add(node.id)
        break
      }
      const options =
        node.kind === 'choice'
          ? choiceState(node, step.values, p.variables).options.filter((x) => !x.reason)
          : []
      const i = [1, 3, 4].includes(seed)
        ? 0
        : seed === 2
          ? options.length - 1
          : Math.floor(draw(rng) * options.length)
      step = advance(p, step, options[i]?.port.id, () =>
        seed === 1
          ? 0
          : seed === 3
            ? node.title === '祭出法宝' || node.title === '求同道结阵'
              ? 0.99
              : 0
            : seed === 4
              ? 0.9999
              : draw(rng),
      )
    }
  }
  assert.deepEqual([...seen].sort(), ['ascended', 'exhausted', 'failed', 'legacy', 'retreat', 'slain'])
})
test('凡人问仙 · 复现设计稿选徒样例，亲和硬门槛优先，只能补投一次', () => {
  const s = birth(12)
  s.event = 'school'
  s.root = 3
  s.affinity = [26, 48, 35, 72, 65]
  Object.assign(s.v, { luck: 72, wisdom: 60 })
  assert.deepEqual(admission(s, 0).odds, [45, 30, 23, 2])
  assert.equal(admission(s, 1).allowed, false)
  assert.deepEqual(admission(s, 2).odds, [20, 25, 45, 10])
  assert.deepEqual(admission(s, 3).odds, [8, 12, 55, 25])
  assert.throws(() => choose(s, 1))
  s.rng = 0
  choose(s, 0)
  assert.equal(s.event, 'school')
  assert.throws(() => choose(s, 0))
  s.rng = 2000
  choose(s, 2)
  assert.equal(s.event, '')
  assert.equal(s.v.sect, 0)
})
test('凡人问仙 · 入门不跳境，按身份每三轮发放，退宗保留物资，停止福利', () => {
  const s = birth(5)
  s.event = 'school'
  s.affinity[0] = 80
  s.rng = 1800
  choose(s, 3)
  assert.equal(s.v.realm, 0)
  assert.ok(s.v.sect && s.v.rank)
  const coin = s.v.coin
  const rest = () => {
    act(s, 'rest')
    choose(s, 0)
  }
  rest()
  rest()
  assert.equal(s.v.coin, coin)
  rest()
  assert.equal(s.wages, 3)
  assert.ok(s.v.coin > coin)
  const paid = s.v.coin
  rest()
  rest()
  assert.equal(s.v.coin, paid)
  act(s, 'leave')
  choose(s, 0)
  rest()
  rest()
  rest()
  assert.equal(s.v.coin, paid)
  assert.equal(s.wages, 0)
  assert.equal(s.v.sect, 0)
})
test('凡人问仙 · 宝匣扣费一次、总概率守恒、上品丹不跨境', () => {
  const s = birth(1)
  s.v.realm = 2
  s.v.coin = 20
  s.event = 'chest'
  for (const luck of [0, 30, 80, 100]) {
    s.v.luck = luck
    assert.equal(
      chestOdds(s).reduce((n, p) => n + Math.round(p * 100), 0),
      10000,
    )
  }
  s.rng = 1700
  choose(s, 0)
  assert.equal(s.turn, 1)
  assert.equal(s.v.coin, 10)
  assert.equal(s.v.realm, 2)
  assert.equal(s.v.qi, threshold(s))
  assert.throws(() => choose(s, 0))
})
test('凡人问仙 · 支线准入、机缘与概率边界', () => {
  const s = birth(44)
  s.v.luck = 30
  assert.ok(Math.abs(opportunity(s) - 0.168) < 1e-8)
  s.v.luck = 80
  assert.ok(Math.abs(opportunity(s) - 0.248) < 1e-8)
  assert.deepEqual(eligible(s), ['beast'])
  s.v.rival = -1
  s.v.realm = 2
  s.v.forbidden = 1
  assert.deepEqual(eligible(s), ['jade', 'foe', 'dark', 'beast'])
  s.quests.foe = { at: 2, step: 3, status: '完成' }
  assert.ok(!eligible(s).includes('foe'))
  const p = battle(s, 'robber')
  s.v.gear++
  s.v.swift++
  assert.ok(battle(s, 'robber').win > p.win && battle(s, 'robber').flee > p.flee)
  const before = breakthrough(s)
  s.v.hp = 20
  assert.ok(breakthrough(s) < before)
  for (let seed = 1; seed < 5000; seed += 113) {
    s.event = 'robber'
    s.rng = seed
    const copy = structuredClone(s)
    const chance = scene(s).options[0].chance!
    const ok = roll(copy, [chance, 100 - chance]) === 0
    const life = structuredClone(s)
    choose(life, 0)
    assert.equal(life.v.record > 0, ok)
  }
})
test('凡人问仙 · 同种子重放与四种灵根飞升、四条支线和不同死因', () => {
  const rootsSeen = new Set<string>(),
    threads = new Set<string>(),
    ends = new Set<string>()
  for (const seed of [182, 1929, 2026, 3073, 1, 2, 3, 12, 123, 693]) {
    const { s, decisions } = run(seed, '稳健')
    assert.deepEqual(replay(seed, decisions), s)
    assert.ok(s.turn <= limit)
    assert.ok(honors(s).title)
    assert.ok(Object.keys(s.quests).length <= 2)
    ends.add(s.end!)
    if (s.end === 'ascended') rootsSeen.add(roots[s.root].name)
    for (const [q, state] of Object.entries(s.quests)) if (state.status === '完成') threads.add(q)
  }
  assert.equal(rootsSeen.size, 4)
  assert.equal(threads.size, 4)
  assert.deepEqual([...ends].sort(), ['ascended', 'exhausted', 'failed', 'legacy', 'slain'])
  const s = birth(99)
  retire(s)
  assert.equal(s.end, 'retreat')
})
