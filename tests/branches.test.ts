import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { advance, initial, validate } from '../src/domain/graph.ts'
import { distribution, randomPort, removePort } from '../src/domain/branches.ts'
import { parseFile, playable, toFile } from '../src/domain/projectFile.ts'
import { script } from '../src/export/handoff.ts'
import { toScene } from '../src/player/playback.ts'

test('概率按百分比分配，未指定的分支平分剩余，边界和零概率准确', () => {
  const p = demo()
  const node = p.nodes[1]
  node.kind = 'random'
  const [a, b, c] = node.ports
  assert.equal(randomPort(node.ports, 1 / 3), b)
  a.probability = 70
  assert.deepEqual(distribution(node.ports).percentages, [70, 15, 15])
  const run = (x: number) => advance(p, advance(p, initial(p)), undefined, () => x)
  assert.equal(run(0.69999).id, a.to)
  assert.equal(run(0.7).id, b.to)
  assert.equal(run(0.85).id, c.to)
  assert.match(script(p), /15%/)
  a.probability = 0
  b.probability = 100
  assert.equal(run(0).id, b.to)
  assert.equal(run(0.9999999).id, b.to)
  b.probability = 33.33
  a.probability = 33.34
  c.probability = 33.33
  assert.equal(run(0.6667).id, c.to)
  assert.deepEqual(parseFile(toFile(p)), p)
})

test('不合规的概率合计可保存为草稿，禁止运行；文件拒绝越界值', () => {
  const p = demo()
  const n = p.nodes[1]
  n.kind = 'random'
  n.ports.forEach((o) => (o.probability = 20))
  assert.match(validate(parseFile(toFile(p)))[0].message, /还差 40%/)
  assert.throws(() => playable(p))
  n.ports[0].probability = 75
  assert.throws(() => randomPort(n.ports, 0.5), /减少 15%/)
  for (const value of [101, -1, 0.001]) {
    n.ports[0].probability = value
    assert.throws(() => toFile(p))
  }
  n.ports[0].probability = 60
  n.kind = 'choice'
  assert.throws(() => toFile(p))
})

test('超时沿指定出口继续执行条件与变量，手动选择优先，移除默认项后回退首项', () => {
  const p = demo()
  const n = p.nodes[1],
    choice = advance(p, initial(p))
  assert.throws(() => advance(p, choice, null))
  n.timeout = { seconds: 5, portId: n.ports[2].id }
  const loaded = parseFile(toFile(p))
  assert.match(script(loaded), /5 秒.*修改数值/)
  const trace = toScene(loaded, choice, null)
  assert.match(trace[0].note, /超时.*修改数值/)
  assert.equal(trace.at(-1)?.values[p.variables[0].id], 60)
  assert.equal(advance(loaded, choice, n.ports[0].id).id, n.ports[0].to)
  removePort(n, 2)
  assert.equal(n.timeout.portId, n.ports[0].id)
  n.timeout.portId = 'missing'
  assert.throws(() => toFile(p))
  n.timeout = { seconds: 0, portId: n.ports[1].id }
  assert.throws(() => toFile(p))
})
