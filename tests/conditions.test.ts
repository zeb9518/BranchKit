import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, block, blank, initial, validate } from '../src/domain/graph.ts'
import {
  nodeCondition,
  setNodeCondition,
  usesVariable,
  type ConditionRule,
} from '../src/domain/conditions.ts'
import { choiceState } from '../src/domain/choices.ts'
import { parseFile, playable, toFile } from '../src/domain/projectFile.ts'
import { script } from '../src/export/handoff.ts'
import { toScene } from '../src/player/playback.ts'

function fixture() {
  const project = blank('列车检票', '旅行')
  project.variables = [
    { id: 'time', name: '剩余时间', value: 21 },
    { id: 'cash', name: '余额', value: 100 },
  ]
  const [start, yes] = project.nodes
  const effect = block('effect', 0, 0, 'time')
  effect.op = '-='
  effect.value = 1
  const node = block('condition', 0, 0, 'time')
  const no = block('end', 0, 0)
  start.ports[0].to = effect.id
  effect.ports[0].to = node.id
  node.ports[0].to = yes.id
  node.ports[1].to = no.id
  project.nodes.push(effect, node, no)
  const rules: ConditionRule[] = [
    { variable: 'time', op: '≥', value: 20 },
    { variable: 'cash', op: '≥', value: 101 },
  ]
  return { project, node, yes, no, rules }
}

test('条件节点与选项对同一组规则给出相同结果，按赋值后的数据自动走对应出口', () => {
  const { project, node, yes, no, rules } = fixture()
  const choice = block('choice', 0, 0)
  for (const match of ['all', 'any'] as const) {
    setNodeCondition(node, { match, rules })
    choice.ports[0].condition = { match, rules, unmet: 'disable' }
    for (const [time, cash] of [
      [21, 100],
      [20, 101],
      [21, 101],
      [20, 100],
    ]) {
      const start = { ...initial(project), values: { time, cash } }
      const [effect, judgment, end] = toScene(project, start)
      const expected = match === 'all' ? time >= 21 && cash >= 101 : time >= 21 || cash >= 101
      assert.equal(end.id, expected ? yes.id : no.id)
      assert.equal(!choiceState(choice, judgment.values, project.variables).options[0].reason, expected)
      assert.equal(judgment.values.time, time - 1)
      assert.equal(effect.values.time, time)
      assert.ok(end.note.includes(match === 'all' ? ' 且 ' : ' 或 '))
      assert.ok(end.note.endsWith(expected ? ' · 满足' : ' · 不满足'))
    }
    assert.deepEqual(parseFile(toFile(playable(project))), project)
    assert.ok(
      script(project).includes(
        match === 'all' ? '剩余时间 ≥ 20 且 余额 ≥ 101' : '剩余时间 ≥ 20 或 余额 ≥ 101',
      ),
    )
  }
})

test('旧格式单条件可编辑，添加规则和移除首条都保留出口，检查所有变量引用', () => {
  const { project, node, rules, no } = fixture()
  const old = toFile(project)
  assert.deepEqual(parseFile(old), project)
  const connections = structuredClone(node.ports)
  setNodeCondition(node, { match: 'any', rules })
  assert.equal(usesVariable(node, 'cash'), true)
  assert.equal(usesVariable(node, 'time'), true)
  setNodeCondition(node, rules[1])
  assert.equal(usesVariable(node, 'time'), false)
  assert.equal(node.condition, undefined)
  assert.deepEqual(nodeCondition(node), rules[1])
  assert.deepEqual(node.ports, connections)
  assert.equal(advance(project, { ...initial(project), id: node.id }).id, no.id)
  assert.deepEqual(parseFile(toFile(project)), project)
})

test('禁止空组合、错误运算符、无效变量及把节点级条件写到其他类型', () => {
  const { project, node, rules, yes } = fixture()
  setNodeCondition(node, { match: 'all', rules })
  for (const patch of [
    { rules: [] },
    { match: 'some' },
    { unmet: 'hide' },
    { rules: [{ ...rules[0], op: '+=' }] },
  ]) {
    const file = toFile(project)
    Object.assign(file.project.nodes.find((n) => n.id === node.id)!.condition!, patch)
    assert.throws(() => parseFile(file))
  }
  yes.condition = node.condition
  assert.throws(() => toFile(project))
  delete yes.condition
  project.variables.pop()
  assert.match(validate(project)[0].message, /第 2 条/)
  assert.throws(() => playable(project))
})
