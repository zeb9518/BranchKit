import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choiceState, compare, defaultCondition, operators } from '../src/domain/choices.ts'
import { advance, demo, initial, validate } from '../src/domain/graph.ts'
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
