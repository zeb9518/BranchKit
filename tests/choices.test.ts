import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, operators } from '../src/domain/conditions.ts'
import { choiceState, defaultCondition } from '../src/domain/choices.ts'
import { demo } from './fixture.ts'
import { advance, initial, validate } from '../src/domain/graph.ts'
import { parseFile, playable, toFile } from '../src/domain/projectFile.ts'
import { script } from '../src/export/handoff.ts'

test('触发条件与条件判断共用比较规则，支持相等、负数和小数', () => {
  for (const [value, allowed] of [
    [-1, ['≤', '<', '≠']],
    [-0.5, ['≥', '=', '≤']],
    [0, ['≥', '>', '≠']],
  ] as const) {
    assert.deepEqual(
      operators.filter((op) => compare(value, op, -0.5)),
      allowed,
    )
  }
  assert.equal(compare(NaN, '≠', 10), false)
})

test('按抵达节点时的属性解锁，手动和超时都无法绕过，隐藏项不占位', () => {
  const p = demo()
  const [start, choice, , , effect] = p.nodes
  const [a, b, c] = choice.ports
  const attr = p.variables[0]
  a.condition = { ...defaultCondition(attr), value: 60, unmet: 'hide' }
  b.condition = { ...defaultCondition(attr), value: 61 }
  choice.timeout = { seconds: 3, portId: a.id }
  const before = advance(p, initial(p))
  const state = choiceState(choice, before.values, p.variables)
  assert.deepEqual(
    state.options.map((o) => o.port.id),
    [b.id, c.id],
  )
  assert.match(state.options[0].reason!, /灵力 ≥ 61.*当前 50/)
  assert.throws(() => advance(p, before, a.id))
  assert.throws(() => advance(p, before, b.id))
  assert.equal(advance(p, before, null).id, c.to)
  start.ports[0].to = effect.id
  c.to = effect.ports[0].to
  effect.ports[0].to = choice.id
  const after = advance(p, advance(p, initial(p)))
  assert.equal(after.values[attr.id], 60)
  assert.equal(advance(p, after, a.id).id, a.to)
  assert.equal(advance(p, after, null).id, a.to)
  assert.equal(attr.value, 50)
  assert.deepEqual(parseFile(toFile(playable(p))), p)
  assert.match(script(p), /灵力 ≥ 60，不满足时隐藏/)
  assert.match(script(p), /灵力 ≥ 61，不满足时置灰/)
})

test('全部锁定时停用倒计时，缺失变量、错误节点类型和异常参数均不能运行', () => {
  const p = demo()
  const choice = p.nodes[1]
  const condition = { ...defaultCondition(p.variables[1]), value: 20 }
  choice.ports.forEach((o) => (o.condition = condition))
  choice.timeout = { seconds: 5, portId: choice.ports[1].id }
  const s = advance(p, initial(p))
  const state = choiceState(choice, s.values, p.variables)
  assert.equal(state.blocked, true)
  assert.equal(state.timeout, undefined)
  assert.throws(() => advance(p, s, null))
  const file = toFile(p)
  const first = file.project.nodes[1].ports[0]
  for (const invalid of [{ op: '==' }, { value: Infinity }, { unmet: 'open' }]) {
    first.condition = Object.assign({ ...condition }, invalid)
    assert.throws(() => parseFile(file))
  }
  p.variables.pop()
  assert.match(validate(p)[0].message, /触发条件/)
  assert.throws(() => playable(p))
  delete choice.timeout
  choice.kind = 'random'
  assert.throws(() => toFile(p))
})

test('全部与任意按当前灵力和悟性判断，临界值可选，隐藏、置灰和超时共用判定', () => {
  const p = demo()
  const n = p.nodes[1]
  const [a, b, c] = n.ports
  const [energy, wisdom] = p.variables
  const rules = [
    { variable: energy.id, op: '≥' as const, value: 60 },
    { variable: wisdom.id, op: '≥' as const, value: 10 },
  ]
  a.condition = { match: 'all', rules, unmet: 'disable' }
  b.condition = { match: 'any', rules, unmet: 'hide' }
  n.timeout = { seconds: 5, portId: a.id }
  const before = advance(p, initial(p))
  for (const [power, insight] of [
    [59, 9],
    [60, 9],
    [59, 10],
    [60, 10],
    [61, 11],
  ]) {
    const s = { ...before, values: { [energy.id]: power, [wisdom.id]: insight } }
    const all = power >= 60 && insight >= 10
    const any = power >= 60 || insight >= 10
    const state = choiceState(n, s.values, p.variables)
    assert.equal(state.options.length, any ? 3 : 2)
    assert.equal(!!state.options[0].reason, !all)
    if (all) assert.equal(advance(p, s, a.id).id, a.to)
    else assert.throws(() => advance(p, s, a.id))
    if (any) assert.equal(advance(p, s, b.id).id, b.to)
    else assert.throws(() => advance(p, s, b.id))
    assert.equal(advance(p, s, null).id, all ? a.to : any ? b.to : c.to)
  }
  assert.deepEqual(parseFile(toFile(playable(p))), p)
  assert.match(script(p), /灵力 ≥ 60 且 悟性 ≥ 10，不满足时置灰/)
  assert.match(script(p), /灵力 ≥ 60 或 悟性 ≥ 10，不满足时隐藏/)
})

test('组合条件支持同一属性的区间，拒绝缺失变量、空规则与无效组合', () => {
  const p = demo()
  const port = p.nodes[1].ports[0]
  const variable = p.variables[0].id
  port.condition = {
    match: 'all',
    unmet: 'hide',
    rules: [
      { variable, op: '≥', value: 50 },
      { variable, op: '<', value: 55 },
      { variable: p.variables[1].id, op: '≠', value: 0 },
    ],
  }
  const s = advance(p, initial(p))
  assert.equal(advance(p, s, port.id).id, port.to)
  s.values[variable] = 55
  assert.throws(() => advance(p, s, port.id))
  const file = toFile(p)
  for (const patch of [
    { rules: [] },
    { match: 'none' },
    { rules: [{ variable, op: '==', value: 10 }] },
  ]) {
    const malformed = structuredClone(file)
    Object.assign(malformed.project.nodes[1].ports[0].condition!, patch)
    assert.throws(() => parseFile(malformed))
  }
  port.condition.rules[2].variable = 'missing'
  assert.match(validate(p)[0].message, /触发条件/)
  assert.throws(() => playable(p))
})
