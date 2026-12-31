import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, block, validate, advance, initial, layout, destination } from '../src/domain/graph.ts'
import { parseFile, toFile, playable } from '../src/domain/projectFile.ts'
import { toScene } from '../src/player/playback.ts'

function make() {
  const p = blank('四次敲门', '问仙')
  p.variables.push({ id: 'count', value: 0, name: '响声' })
  const [start, end] = p.nodes
  const loop = block('loop', 0, 0),
    pool = block('event', 0, 0)
  const hit = block('effect', 0, 0, 'count'),
    miss = block('effect', 0, 0, 'count')
  loop.value = 4
  start.ports[0].to = loop.id
  loop.ports[0].to = pool.id
  loop.ports[1].to = end.id
  Object.assign(pool.ports[0], { to: hit.id, weight: 3, cooldown: 1 })
  pool.ports[1].to = miss.id
  hit.ports[0].to = miss.ports[0].to = loop.id
  miss.value = 10
  p.nodes.push(loop, pool, hit, miss)
  return { p, loop, pool, hit, miss, end }
}

test('有限循环可重复进入，耗尽后退出，冷却只计算本池访问，回退状态独立', () => {
  const { p, end, pool, loop, hit, miss } = make()
  const before = JSON.stringify(p.nodes.map((n) => n.ports))
  layout(p)
  assert.equal(JSON.stringify(p.nodes.map((n) => n.ports)), before)
  const q = playable(parseFile(toFile(p)))
  const start = initial(q)
  const trace = toScene(q, start, undefined, () => 0)
  assert.deepEqual(
    trace.filter((x) => [hit.id, miss.id].includes(x.id)).map((x) => x.id),
    [hit.id, miss.id, hit.id, miss.id],
  )
  assert.equal(trace.at(-1)?.id, end.id)
  assert.equal(trace.at(-1)?.values.count, 22)
  assert.equal(trace.at(-1)?.counts?.[pool.id], 4)
  assert.equal(trace.at(-1)?.counts?.[loop.id], 5)
  assert.equal(start.counts, undefined)
  assert.equal(trace[1].ready, undefined)
  assert.deepEqual(
    advance(q, trace[1], undefined, () => 0),
    trace[2],
  )
})
test('动态事件只对符合条件的出口按权重抽取，后加出口位于兜底之前', () => {
  const { p, pool, miss, hit } = make()
  const fallback = pool.ports[1]
  const other = destination(p, 'new:' + pool.id)!
  Object.assign(other, { weight: 1, to: miss.id })
  assert.equal(pool.ports.at(-1), fallback)
  assert.deepEqual(validate(p), [])
  const state = { ...initial(p), id: pool.id }
  assert.equal(advance(p, state, undefined, () => 0.7499).id, hit.id)
  assert.equal(advance(p, state, undefined, () => 0.75).id, miss.id)
  pool.ports[0].condition = { variable: 'count', op: '≥', value: 1, unmet: 'hide' }
  assert.equal(advance(p, state, undefined, () => 0).id, miss.id)
  other.condition = pool.ports[0].condition
  assert.match(advance(p, state).note, /兜底/)
  fallback.condition = other.condition
  assert.ok(validate(p).some((i) => i.message.includes('兜底')))
})
test('回路不能绕开次数限制，耗尽出口也不能回到自身', () => {
  const { p, loop, pool, hit, end } = make()
  loop.ports[1].to = pool.id
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
  loop.ports[1].to = end.id
  hit.ports[0].to = pool.id
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
  hit.ports[0].to = loop.id
  loop.value = 0
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
})
