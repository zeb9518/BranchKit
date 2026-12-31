import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './fixture.ts'
import { advance, initial, validate, layout, width } from '../src/domain/graph.ts'
import { parseFile, playable, toFile } from '../src/domain/projectFile.ts'
import { offline, sourceZip } from '../src/export/doubridge.ts'
import { assets } from '../src/export/handoff.ts'
import { unzipSync, strFromU8 } from 'fflate'
test('风险只影响经过该事件的路线，临界值按原路径前进', () => {
  const p = demo(true)
  const b = advance(p, initial(p))
  const story = advance(p, b, p.nodes[1].ports[0].id)
  assert.equal(advance(p, story, undefined, () => 0.1499).id, p.nodes[8].id)
  assert.equal(advance(p, story, undefined, () => 0.15).id, p.nodes[2].id)
  assert.equal(advance(p, b, p.nodes[1].ports[1].id, () => 0).id, p.nodes[3].id)
  p.nodes[7].risk!.chance = 100
  assert.equal(advance(p, story, undefined, () => 0.999).id, p.nodes[8].id)
  p.nodes[7].risk!.to = p.nodes[2].id
  assert.ok(validate(p).some((i) => i.message.includes('结束节点')))
  assert.throws(() => playable(p))
})
test('项目文件往返，禁止导入重复 ID 和未知类型，自动布局保持分区分离', () => {
  const p = demo(true)
  const file = toFile(p)
  assert.deepEqual(parseFile(JSON.parse(JSON.stringify(file))), p)
  file.project.nodes[1].id = file.project.nodes[0].id
  assert.throws(() => parseFile(file))
  assert.throws(() => parseFile({ ...file, version: 2 }))
  layout(p)
  const first = p.nodes.filter((n) => n.stage === p.nodes[0].stage)
  const other = p.nodes.filter((n) => n.stage !== p.nodes[0].stage)
  assert.ok(
    Math.max(...first.map((n) => n.position.x + width(n.kind))) <
      Math.min(...other.map((n) => n.position.x)),
  )
})
test('导出隔离编辑便签、转义内联 HTML、合并同名角色', () => {
  const p = demo()
  p.notes = [
    { id: 'note', text: '私有便签', color: 0, width: 180, height: 150, position: { x: 0, y: 0 } },
  ]
  p.nodes[2].text = '</script><script>window.x=1</script>'
  p.nodes[1].speaker = p.nodes[2].speaker = '路人'
  assert.equal(assets(p).filter((a) => a.kind === 'portrait').length, 1)
  assert.ok(!offline(p, '').includes(p.nodes[2].text))
  const files = unzipSync(sourceZip(p, '', true))
  for (const data of Object.values(files)) assert.ok(!strFromU8(data).includes('私有便签'))
  assert.ok(strFromU8(files['script.md']).includes('路人'))
})
