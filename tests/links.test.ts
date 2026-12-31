import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { canvasRoutes } from '../src/editor/links.ts'
import { outputs } from '../src/domain/graph.ts'

test('连线过滤只影响显示，跨分区、回流、平行选项和提前结局都能按端口评审', () => {
  const p = demo()
  const [start, choice, opening, gate, effect, end, other] = p.nodes
  start.stage = '入口'
  choice.stage = opening.stage = '中间'
  gate.stage = effect.stage = other.stage = end.stage = '出口'
  choice.ports[1].to = opening.id
  gate.ports[0].to = start.id
  opening.risk = { chance: 4, to: other.id }
  const before = structuredClone(p)
  const count = p.nodes.flatMap(outputs).length
  for (const mode of ['local', 'none', 'all'] as const) {
    const { drawn, links } = canvasRoutes(p.nodes, mode)
    if (mode === 'local') {
      assert.ok(drawn.length > 0 && drawn.length < count)
      assert.ok(drawn.every((r) => r.from.stage === r.to.stage && r.to.position.x > r.from.position.x))
      assert.equal(links.get(gate.id)!.outgoing[0].visible, false)
      assert.equal(
        links.get(choice.id)!.outgoing.filter((r) => r.visible && r.to.id === opening.id).length,
        2,
      )
      assert.equal(links.get(opening.id)!.folded, 2)
    } else assert.equal(drawn.length, mode === 'none' ? 0 : count)
    assert.ok(links.get(other.id)!.incoming.some((r) => r.port.id === 'risk:' + opening.id))
    for (const n of p.nodes) {
      const entry = links.get(n.id)!
      assert.deepEqual(
        entry.outgoing.map((r) => r.port),
        outputs(n),
      )
      for (const route of entry.outgoing) assert.ok(links.get(route.to.id)!.incoming.includes(route))
    }
  }
  assert.deepEqual(p, before)
})
