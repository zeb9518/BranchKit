import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, block, validate, advance, initial, layout, destination } from '../src/domain/graph.ts'
import { parseFile, toFile, playable } from '../src/domain/projectFile.ts'
import { toScene } from '../src/player/playback.ts'
import { begin, choices, current, proceed, readLines } from '../src/wenxian/ink.ts'
import { inkProject, upgradeLessons } from '../src/wenxian/inkProject.ts'
import { runInk } from '../server/wenxian/inkSimulate.ts'
import { renderInk } from '../src/wenxian/render.ts'

function make() {
  const p = blank('四次敲门', '问仙')
  p.variables.push({ id: 'count', value: 0, name: '响声' })
  const [start, end] = p.nodes
  const loop = block('loop', 0, 0),
    pool = block('event', 0, 0)
  const hit = block('effect', 0, 0, 'count'),
    miss = block('effect', 0, 0, 'count')
  loop.value = 4
  start.ports[0].to = loop.id
  loop.ports[0].to = pool.id
  loop.ports[1].to = end.id
  Object.assign(pool.ports[0], { to: hit.id, weight: 3, cooldown: 1 })
  pool.ports[1].to = miss.id
  hit.ports[0].to = miss.ports[0].to = loop.id
  miss.value = 10
  p.nodes.push(loop, pool, hit, miss)
  return { p, loop, pool, hit, miss, end }
}

test('有限循环可重复进入，耗尽后退出，冷却只计算本池访问，回退状态独立', () => {
  const { p, end, pool, loop, hit, miss } = make()
  const before = JSON.stringify(p.nodes.map((n) => n.ports))
  layout(p)
  assert.equal(JSON.stringify(p.nodes.map((n) => n.ports)), before)
  const q = playable(parseFile(toFile(p)))
  const start = initial(q)
  const trace = toScene(q, start, undefined, () => 0)
  assert.deepEqual(
    trace.filter((x) => [hit.id, miss.id].includes(x.id)).map((x) => x.id),
    [hit.id, miss.id, hit.id, miss.id],
  )
  assert.equal(trace.at(-1)?.id, end.id)
  assert.equal(trace.at(-1)?.values.count, 22)
  assert.equal(trace.at(-1)?.counts?.[pool.id], 4)
  assert.equal(trace.at(-1)?.counts?.[loop.id], 5)
  assert.equal(start.counts, undefined)
  assert.equal(trace[1].ready, undefined)
  assert.deepEqual(
    advance(q, trace[1], undefined, () => 0),
    trace[2],
  )
})
test('动态事件只对符合条件的出口按权重抽取，后加出口位于兜底之前', () => {
  const { p, pool, miss, hit } = make()
  const fallback = pool.ports[1]
  const other = destination(p, 'new:' + pool.id)!
  Object.assign(other, { weight: 1, to: miss.id })
  assert.equal(pool.ports.at(-1), fallback)
  assert.deepEqual(validate(p), [])
  const state = { ...initial(p), id: pool.id }
  assert.equal(advance(p, state, undefined, () => 0.7499).id, hit.id)
  assert.equal(advance(p, state, undefined, () => 0.75).id, miss.id)
  pool.ports[0].condition = { variable: 'count', op: '≥', value: 1, unmet: 'hide' }
  assert.equal(advance(p, state, undefined, () => 0).id, miss.id)
  other.condition = pool.ports[0].condition
  assert.match(advance(p, state).note, /兜底/)
  fallback.condition = other.condition
  assert.ok(validate(p).some((i) => i.message.includes('兜底')))
})
test('回路不能绕开次数限制，耗尽出口也不能回到自身', () => {
  const { p, loop, pool, hit, end } = make()
  loop.ports[1].to = pool.id
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
  loop.ports[1].to = end.id
  hit.ports[0].to = pool.id
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
  hit.ports[0].to = loop.id
  loop.value = 0
  assert.ok(validate(p).some((i) => i.message.includes('循环')))
})
test('水墨版支持多说话人、逐句回放、编辑后的回应和循环次数', () => {
  const p = playable(parseFile(toFile(inkProject())))
  const opening = p.nodes.find((n) => n.id === 'opening')!
  opening.text = '另一个开场。\n叶知微：你来了。'
  const r = begin(p, 35)
  const beats = readLines(opening, r.life)
  assert.deepEqual(
    beats.map((b) => b.speaker),
    ['旁白', '叶知微'],
  )
  proceed(p, r)
  proceed(p, r)
  assert.equal(current(p, r).id, 'test')
  const port = current(p, r).ports[1]
  port.reply = '我：{灵根}？\n许翁：大可放心。'
  proceed(p, r, port.id)
  assert.equal(current(p, r).id, 'test')
  assert.equal(r.life.turn, 1)
  const copy = JSON.parse(JSON.stringify(r))
  proceed(p, r)
  proceed(p, r)
  assert.equal(current(p, r).id, 'page')
  assert.equal(r.transcript.at(-1)?.speaker, '许翁')
  proceed(p, copy)
  proceed(p, copy)
  assert.deepEqual(JSON.parse(JSON.stringify(r)), copy)
  p.nodes.find((n) => n.kind === 'loop')!.value = 1
  for (let i = 0; i < 70 && !r.final; i++) {
    const n = current(p, r)
    if (!r.result && n.kind === 'choice' && r.page >= readLines(n, r.life).length)
      proceed(
        p,
        r,
        choices(p, r)
          .filter((o) => !o.locked)
          .at(-1)!.id,
      )
    else proceed(p, r)
  }
  assert.equal(r.life.turn, 5)
  assert.equal(r.final, 'legacy')
})
test('水墨版直达场景，选择文字和素材可导出，嵌入用户对白不会结束脚本', () => {
  const p = inkProject()
  const n = p.nodes.find((n) => n.id === 'lamp')!
  n.text = '</script><b>$&'
  const r = begin(p, 42, n.id)
  assert.equal(current(p, r).id, n.id)
  proceed(p, r)
  proceed(p, r, n.ports[1].id)
  while (r.result) proceed(p, r)
  assert.equal(r.step.values.lamp, 2)
  const html = renderInk('/*BRANCHKIT_DATA*/', p)
  assert.ok(!html.includes('</script>'))
  assert.ok(html.includes('\\u003c/script>\\u003cb>$&'))
})
test('真实水墨版六类结局可达，同一种子可重放', () => {
  for (const [seed, kind] of [
    [1, 'legacy'],
    [2, 'exhausted'],
    [1327, 'ascended'],
    [17, 'slain'],
    [21, 'failed'],
    [9, 'retreat'],
  ] as const) {
    const { r } = runInk(seed, seed === 9)
    assert.equal(r.life.end, kind)
    assert.ok(r.life.turn <= 30)
    if (kind === 'ascended') assert.ok(r.transcript.some((line) => line.text === '长高了。'))
  }
  assert.deepEqual(runInk(1327), runInk(1327))
})
test('MCP 回放水墨版时按同一剧本走对白、效果和随机种子', async () => {
  const { playInk } = await import('../server/wenxian/play.ts')
  const p = inkProject()
  const before = playInk(p, 3, [])
  assert.deepEqual(before.options, ['伸手测灵', '先问许翁'])
  const after = playInk(p, 3, [1])
  assert.equal(after.values.turn, 1)
  assert.match(after.trace.at(-1)!.title, /残页/)
  assert.ok(after.trace.flatMap((x) => x.lines).some((b) => b.text.includes('单灵根')))
})

test('水墨图集 · 所有帧在网格内，明确指定姿态优先于场次预设', async () => {
  const { roster, sheets, dimensions } = await import('../src/wenxian/atlas.ts')
  const { artwork } = await import('../src/wenxian/art.ts')
  const { readFileSync } = await import('node:fs')
  const p = inkProject()
  const names = new Set(roster.map((r) => r.name))
  assert.equal(names.size, 12)
  const frames = new Set<string>()
  for (const role of roster)
    for (const pose of role.poses) {
      const { rows, columns } = dimensions(pose.sheet)
      assert.ok(pose.cell >= 0 && pose.cell < rows * columns)
      assert.ok(readFileSync('public/wenxian/' + pose.sheet + '.webp').length)
      frames.add(pose.sheet + ':' + pose.cell)
    }
  assert.equal(frames.size, 28)
  assert.equal(artwork(p).filter((a) => a.kind === 'atlas').length, sheets.length)
  const r = begin(p, 3, 'test')
  const n = current(p, r)
  assert.equal(readLines(n, r.life)[0].pose, '静听')
  n.text = '许翁【递纸】：信给你。\n我：多谢。\n叶知微【捧灯】：等一等。'
  assert.deepEqual(
    readLines(n, r.life).map((b) => [b.speaker, b.pose]),
    [
      ['许翁', '递纸'],
      ['我', undefined],
      ['叶知微', '捧灯'],
    ],
  )
  assert.equal(readLines(n, r.life, '沈鹤年【负伤】：借我一截布。')[0].pose, '负伤')
})

test('长老考察可在常规事件仍可选时抽中，升级仅补原版事件池一次', () => {
  const p = inkProject()
  const old = structuredClone(p)
  const pool = old.nodes.find((n) => n.id === 'sectPool')!
  pool.ports = pool.ports.filter((o) => o.id !== 'sect_lesson')
  const clean = structuredClone(old)
  const imported = parseFile(toFile(old))
  upgradeLessons(imported, p)
  assert.deepEqual(imported, p)
  upgradeLessons(old, p)
  upgradeLessons(old, p)
  assert.deepEqual(old, p)
  const altered = clean.nodes.find((n) => n.id === 'sectPool')!
  altered.ports[0].weight = 14
  const before = structuredClone(clean)
  upgradeLessons(clean, p)
  assert.deepEqual(clean, before)
  const s = initial(p)
  s.id = pool.id
  assert.equal(advance(p, s, undefined, () => 0.999).id, 'teach')
  assert.ok(runInk(3, true).r.life.log.some((row) => row.id === 'teach'))
})

test('评审可查所有遭遇的默认回应，展示抽匣与失手结果且不改动剧情', async () => {
  const { sampleOutcomes } = await import('../src/wenxian/review.ts')
  const p = inkProject()
  const before = structuredClone(p)
  for (const n of p.nodes.filter((n) => n.encounter)) {
    const samples = sampleOutcomes(n)
    assert.equal(samples.size, n.ports.length, n.title)
    if (n.id === 'chest') assert.match(samples.get(n.ports[0].id)!.reply!, /洗髓珠/)
    if (n.id === 'portal') assert.ok(samples.get(n.ports[0].id)!.failure)
  }
  assert.deepEqual(p, before)
})
