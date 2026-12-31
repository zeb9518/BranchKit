import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { blank, block, initial, advance, validate, layout } from '../src/domain/graph.ts'

test('两个示例均可校验，布局不改变出口', () => {
  for (const p of [demo(), demo(true)]) {
    const ports = JSON.stringify(p.nodes.map((n) => n.ports))
    layout(p)
    assert.deepEqual(validate(p), [])
    assert.equal(JSON.stringify(p.nodes.map((n) => n.ports)), ports)
  }
})
test('从空白开始，经剧情到结局', () => {
  const p = blank('旅途', '冒险')
  const story = block('story', 200, 0)
  story.text = '海平面上，远帆渐渐出现。'
  p.nodes[0].ports[0].to = story.id
  story.ports[0].to = p.nodes[1].id
  p.nodes.push(story)
  assert.deepEqual(validate(p), [])
  const s = advance(p, initial(p))
  assert.equal(s.id, story.id)
  assert.equal(advance(p, s).id, p.nodes[1].id)
})
test('分支需要连接，孤立节点和循环均可被识别', () => {
  const p = demo()
  delete p.nodes[1].ports[0].to
  assert.ok(validate(p).some((i) => i.message.includes('未连接')))
  assert.ok(validate(p).some((i) => i.message.includes('无法到达')))
  p.nodes[1].ports[0].to = p.nodes[2].id
  p.nodes[2].ports[0].to = p.nodes[1].id
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
})
test('条件边界与非法选择', () => {
  const p = demo()
  p.variables[0].value = 60
  const start = advance(p, initial(p))
  assert.throws(() => advance(p, start, 'unknown'))
  const condition = advance(p, start, p.nodes[1].ports[1].id)
  assert.equal(advance(p, condition).id, p.nodes[5].id)
})
test('随机分支可以走向不同出口', () => {
  const p = demo()
  p.nodes[1].kind = 'random'
  const s = advance(p, initial(p))
  assert.equal(advance(p, s, undefined, () => 0).id, p.nodes[2].id)
  assert.equal(advance(p, s, undefined, () => 0.99).id, p.nodes[4].id)
})

import { alignNodes, distribute, snapNode } from '../src/editor/alignment.ts'

test('吸附按屏幕距离计算，分布保留最外侧卡片', () => {
  const nodes = [block('start', 0, 0), block('story', 235, 99), block('end', 600, 105)]
  const last = nodes[2]
  assert.equal(snapNode(last, { x: 600, y: 104 }, nodes, {}, 1).position.y, 99)
  assert.equal(snapNode(last, { x: 600, y: 104 }, nodes, {}, 2).position.y, 104)
  alignNodes(nodes, {}, 'y', 0)
  assert.deepEqual(
    nodes.map((n) => n.position.y),
    [0, 0, 0],
  )
  distribute(nodes, {}, 'x')
  assert.deepEqual(
    nodes.map((n) => n.position.x),
    [0, 266, 600],
  )
})
