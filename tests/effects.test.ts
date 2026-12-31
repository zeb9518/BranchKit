import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { advance, initial, validate } from '../src/domain/graph.ts'
import { referenceLabel, usesVariable } from '../src/domain/conditions.ts'
import { attributeReferences } from '../src/domain/objects.ts'
import { parseFile, toFile } from '../src/domain/projectFile.ts'
import { script } from '../src/export/handoff.ts'
import { toScene } from '../src/player/playback.ts'

function setup() {
  const p = demo(true)
  p.objects = [
    { id: 'team', name: '团队', category: '组织' },
    { id: 'shop', name: '店铺', category: '设施' },
  ]
  const [xp, cash] = p.variables
  xp.objectId = 'team'
  cash.objectId = 'shop'
  const node = p.nodes[1]
  const port = node.ports[1]
  port.condition = { variable: cash.id, op: '≥', value: 100, unmet: 'disable' }
  port.effects = [
    { variable: cash.id, op: '-=', value: 12.5 },
    { variable: xp.id, op: '=', value: 57 },
    { variable: xp.id, op: '+=', value: 3 },
  ]
  return { p, node, port, xp, cash, start: advance(p, initial(p)) }
}
test('选项跨对象赋值按顺序生效，后继条件立即使用新值，回退重选不叠加', () => {
  const { p, port, xp, cash, start } = setup()
  const loaded = parseFile(JSON.parse(JSON.stringify(toFile(p))))
  assert.deepEqual(loaded, p)
  assert.deepEqual(validate(loaded), [])
  assert.match(script(loaded), /店铺 · 积蓄 -= 12.5、团队 · 经验 = 57、团队 · 经验 \+= 3/)
  const steps = toScene(loaded, start, port.id)
  assert.equal(steps.at(-1)?.id, p.nodes[5].id)
  assert.deepEqual(steps.at(-1)?.values, { [xp.id]: 60, [cash.id]: 87.5 })
  assert.match(steps[0].note, /店铺 · 积蓄 100 → 87.5.*团队 · 经验 50 → 57.*57 → 60/)
  assert.deepEqual(start.values, { [xp.id]: 50, [cash.id]: 100 })
  assert.deepEqual(toScene(loaded, start, port.id), steps)
})
test('超时执行实际选中的效果，跳过锁定项，提前结局也保留效果', () => {
  const { p, port, node, xp, cash, start } = setup()
  node.timeout = { seconds: 1, portId: port.id }
  node.risk = { chance: 100, to: p.nodes[6].id }
  const timeout = advance(p, start, null)
  assert.equal(timeout.values[xp.id], 60)
  assert.equal(timeout.id, node.risk.to)
  assert.match(timeout.note, /超时.*提前结局/)
  start.values[cash.id] = 90
  node.ports[0].effects = [{ variable: xp.id, op: '+=', value: 1 }]
  for (const unmet of ['disable', 'hide'] as const) {
    port.condition!.unmet = unmet
    assert.throws(() => advance(p, start, port.id), /没有可用/)
    assert.deepEqual(advance(p, start, null).values, { [xp.id]: 51, [cash.id]: 90 })
  }
})
test('引用按节点去重，区分写入和读写，识别缺失属性及错误效果', () => {
  const { p, node, port, xp, cash, start } = setup()
  assert.deepEqual(attributeReferences([node]).get(xp.id), [node])
  assert.ok(usesVariable(node, xp.id))
  assert.equal(referenceLabel(node, xp.id), '写入')
  assert.equal(referenceLabel(node, cash.id), '读写')
  const last = port.effects!.at(-1)!
  last.variable = 'missing'
  assert.throws(() => toFile(p), /不存在的属性/)
  assert.ok(validate(p).some((issue) => issue.message.includes('第 3 条效果')))
  assert.throws(() => advance(p, start, port.id), /有效的赋值属性/)
  assert.equal(start.values[cash.id], 100)
  last.variable = xp.id
  Object.assign(last, { op: '*=' })
  assert.throws(() => toFile(p))
  last.op = '+='
  p.nodes[0].ports[0].effects = port.effects
  assert.throws(() => toFile(p), /仅选项分支/)
})
test('数值溢出不会写入这一批中的任何修改', () => {
  const { p, port, start, xp, cash } = setup()
  port.effects![1].value = Number.MAX_VALUE
  port.effects![2].value = Number.MAX_VALUE
  assert.throws(() => advance(p, start, port.id), /数值超出范围/)
  assert.deepEqual(start.values, { [xp.id]: 50, [cash.id]: 100 })
})
