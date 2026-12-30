import test from 'node:test'
import assert from 'node:assert/strict'
import { inkProject } from '../src/wenxian/inkProject.ts'
import { canvasRoutes } from '../src/editor/links.ts'
import { outputs } from '../src/domain/graph.ts'

test('连线过滤只影响显示，跨分区、回流、平行选项和提前结局都能按端口评审', () => {
  const p = inkProject()
  const opening = p.nodes.find((n) => n.id === 'opening')!
  opening.risk = { chance: 4, to: 'retreat' }
  const before = structuredClone(p)
  const count = p.nodes.flatMap(outputs).length
  for (const mode of ['local', 'none', 'all'] as const) {
    const { drawn, links } = canvasRoutes(p.nodes, mode)
    if (mode === 'local') {
      assert.ok(drawn.length > 0 && drawn.length < count / 3)
      assert.ok(drawn.every((r) => r.from.stage === r.to.stage && r.to.position.x > r.from.position.x))
      assert.equal(links.get('teach')!.outgoing[0].visible, false)
      assert.equal(links.get('test')!.outgoing.filter((r) => r.visible && r.to.id === 'page').length, 2)
      assert.equal(links.get('opening')!.folded, 1)
    } else assert.equal(drawn.length, mode === 'none' ? 0 : count)
    assert.ok(links.get('retreat')!.incoming.some((r) => r.port.id === 'risk:opening'))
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
