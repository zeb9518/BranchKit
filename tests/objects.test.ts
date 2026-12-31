import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { initial, advance, validate } from '../src/domain/graph.ts'
import {
  objectProblem,
  qualifiedVariables,
  moveAttributes,
  attributeReferences,
  attributeTarget,
  objectGroups,
} from '../src/domain/objects.ts'
import { toFile, parseFile } from '../src/domain/projectFile.ts'
import { offline } from '../src/export/doubridge.ts'
import { script } from '../src/export/handoff.ts'
import { synchronize } from '../server/revisions.ts'

test('旧变量无损归属任意类型的对象，引用不变，运行结果与交接文档按对象区分', () => {
  const p = demo(true)
  const original = JSON.stringify(p.nodes)
  assert.deepEqual(parseFile(toFile(p)), p)
  p.objects = [
    { id: 'team', name: '团队', category: '组织' },
    { id: 'lead', name: '队长', category: '人物' },
  ]
  const [a, b] = p.variables
  p.variables = moveAttributes(p, new Set([a.id, b.id]), 'team')
  p.variables = moveAttributes(p, new Set([b.id]), 'lead')
  p.variables[1].name = a.name
  assert.equal(objectProblem(p), undefined)
  assert.deepEqual(
    qualifiedVariables(p).map((v) => v.name),
    ['团队 · 经验', '队长 · 经验'],
  )
  assert.equal(JSON.stringify(p.nodes), original)
  assert.deepEqual(validate(p), [])
  const branch = advance(p, initial(p))
  const effect = advance(p, branch, p.nodes[1].ports[2].id)
  const end = advance(p, effect)
  assert.equal(end.values[a.id], 60)
  assert.equal(end.values[b.id], 100)
  assert.match(end.note, /团队 · 经验/)
  assert.match(script(p), /队长 · 经验 = 100/)
  assert.match(offline(p, ''), /"objectId":"team"/)
  assert.deepEqual(parseFile(JSON.parse(JSON.stringify(toFile(p)))), p)
  assert.throws(() => moveAttributes(p, new Set([a.id]), 'lead'), /同名属性/)
  assert.equal(p.variables[0].objectId, 'team')
  const [team, lead] = p.objects
  assert.throws(() => toFile({ ...p, objects: [] }), /找不到属性/)
  assert.throws(() => toFile({ ...p, objects: [team, team] }), /对象 ID 重复/)
  assert.throws(() => toFile({ ...p, objects: [team, { ...lead, name: '团队' }] }), /对象名称已存在/)
  p.variables = moveAttributes(p, new Set([a.id]), '')
  assert.equal('objectId' in p.variables[0], false)
  assert.throws(() => moveAttributes(p, new Set([b.id]), ''), /全局变量名已存在/)
})

test('按类别、对象和属性搜索，重复出现的组合规则每个节点只显示一次', () => {
  const p = demo(true)
  p.objects = [{ id: 'a', name: '工坊', category: '营地' }]
  const v = p.variables[0]
  v.objectId = 'a'
  const rule = { variable: v.id, op: '≥' as const, value: 1 }
  for (const port of p.nodes[1].ports)
    port.condition = { rules: [rule, rule], match: 'all', unmet: 'hide' }
  const refs = attributeReferences(p.nodes)
  assert.deepEqual(
    refs.get(v.id)?.map((n) => n.kind),
    ['choice', 'condition', 'effect'],
  )
  for (const term of ['工坊', '营地', '经验'])
    assert.deepEqual(
      objectGroups(p, term).map((o) => o.visible),
      [[v]],
    )
  assert.deepEqual(objectGroups(p, '不存在'), [])
})

test('模拟云端同步保留对象和归属，改名后条件节点仍能执行', async () => {
  const files = new Map<string, string>()
  const bucket = {
    list: async () => [...files.keys()],
    get: async (k: string) => files.get(k)!,
    put: async (k: string, d: string) => {
      files.set(k, d)
    },
  }
  const p = demo(true)
  p.objects = [{ id: 'boat', name: '小舟', category: '载具' }]
  p.variables[0].objectId = 'boat'
  const empty = { projects: [], base: {}, skip: [] }
  const start = await synchronize(bucket, { ...empty, projects: [p] })
  assert.deepEqual((await synchronize(bucket, empty)).projects, [p])
  p.objects[0].name = '远航号'
  await synchronize(bucket, { ...empty, projects: [p], base: start.base })
  const [download] = (await synchronize(bucket, empty)).projects
  const choice = advance(download, initial(download))
  const condition = advance(download, choice, p.nodes[1].ports[1].id)
  assert.match(advance(download, condition).note, /远航号 · 经验/)
})

test('快捷输入按对象复用已有属性，区分全局、同名属性与不完整输入', () => {
  const p = demo(true)
  const owner = { id: 'first', name: '分店', category: '组织' }
  p.objects = [owner]
  const member = { id: 'sales', objectId: 'first', name: '经验', value: 42 }
  p.variables.push(member)
  for (const path of ['分店.经验', '分店 · 经验', '分店 。 经验', '分店．经验'])
    assert.equal(attributeTarget(p, path).existing, member)
  assert.equal(attributeTarget(p, '经验').existing, p.variables[0])
  assert.equal(attributeTarget(p, '经验', owner).existing, member)
  assert.equal(attributeTarget(p, '总部.经验').existing, undefined)
  assert.equal(attributeTarget(p, '分店.业绩').object, owner)
  for (const path of ['.', '分店.', '总部..业绩', '.人数', 'a'.repeat(33) + '.人数'])
    assert.ok(attributeTarget(p, path).error)
})
