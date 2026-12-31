import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { initial, block, validate } from '../src/domain/graph.ts'
import { addSideStory, incomingRoutes } from '../src/domain/routes.ts'
import { toScene, duration } from '../src/player/playback.ts'
import { toFile, parseFile } from '../src/domain/projectFile.ts'
import { script } from '../src/export/handoff.ts'

test('支线汇合后保留变量，直达主线不执行支线事件', () => {
  const p = demo()
  const [, choice, main] = p.nodes
  const original = choice.ports[0]
  const id = addSideStory(p, choice.id, original.id)
  const side = p.nodes.find((n) => n.id === id)!
  side.text = '遇见故友'
  const effect = block('effect', 0, 0, p.variables[0].id)
  side.ports[0].to = effect.id
  effect.ports[0].to = main.id
  p.nodes.push(effect)
  assert.deepEqual(validate(p), [])
  assert.equal(incomingRoutes(p.nodes).get(main.id)?.length, 2)
  const start = toScene(p, initial(p))[0]
  const direct = toScene(p, start, original.id)[0]
  const detour = toScene(p, start, choice.ports.at(-1)!.id)[0]
  assert.equal(detour.id, id)
  const merged = toScene(p, detour).at(-1)!
  assert.equal(direct.id, merged.id)
  assert.equal(merged.values[p.variables[0].id], 51)
  assert.equal(direct.values[p.variables[0].id], 50)
})
test('按字数、手动、定时、跳过模式可往返，自动跳过仍计算风险', () => {
  const p = demo()
  const [, choice, scene] = p.nodes
  const start = toScene(p, initial(p))[0]
  assert.equal(duration(choice), 0)
  assert.ok(duration(scene) >= 3)
  scene.timing = { mode: 'manual' }
  assert.equal(duration(scene), 0)
  scene.timing = { mode: 'timed', seconds: 2.5 }
  const loaded = parseFile(toFile(p))
  assert.equal(duration(loaded.nodes[2]), 2.5)
  assert.match(script(loaded), /定时 · 2.5 秒/)
  scene.timing.seconds = -1
  assert.throws(() => toFile(p))
  scene.timing = { mode: 'skip' }
  scene.risk = { chance: 10, to: p.nodes[6].id }
  const run = (draw: number) => toScene(p, start, choice.ports[0].id, () => draw)
  assert.deepEqual(
    run(0.9).map((n) => n.id),
    [scene.id, p.nodes[5].id],
  )
  assert.equal(run(0).at(-1)?.id, p.nodes[6].id)
  choice.timing = { mode: 'timed', seconds: 2 }
  assert.throws(() => toFile(p))
})
