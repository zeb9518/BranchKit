import { test, expect } from '@playwright/test'
import { blank, block, layout } from '../src/domain/graph.ts'
import { toFile } from '../src/domain/projectFile.ts'
test('普通项目在画布改循环与冷却，试玩、回退和手机均沿相同路径', async ({ page }) => {
  const p = blank('溪边听钟', '故事')
  const [start, end] = p.nodes
  const loop = block('loop', 0, 0),
    event = block('event', 0, 0),
    a = block('story', 0, 0),
    b = block('story', 0, 0)
  start.ports[0].to = loop.id
  loop.ports[0].to = event.id
  loop.ports[1].to = end.id
  event.ports[0].to = a.id
  event.ports[1].to = b.id
  a.text = '钟声响了'
  b.text = '山谷寂静'
  for (const n of [a, b]) {
    n.ports[0].to = loop.id
    n.timing = { mode: 'manual' }
  }
  p.nodes.push(loop, event, a, b)
  layout(p)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await button('全部项目').click()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'loop.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(toFile(p))),
    })
  await page.locator('.card.loop').click()
  await page.getByLabel('最多循环次数').fill('2')
  await button('关闭').click()
  await page.locator('.card.event').click()
  await page.getByLabel('冷却次数').fill('1')
  await page.getByLabel('权重', { exact: true }).fill('4')
  await button('运行测试').click()
  await button('开始试玩').click()
  await expect(page.locator('.narration')).toHaveText(a.text)
  await page.locator('.panel .primary.wide').click()
  await expect(page.locator('.narration')).toHaveText(b.text)
  await button('上一步').click()
  await expect(page.locator('.narration')).toHaveText(a.text)
  await page.locator('.panel .primary.wide').click()
  await expect(page.locator('.narration')).toHaveText(b.text)
  await page.locator('.panel .primary.wide').click()
  await expect(page.locator('.narration')).toHaveText(end.text)
  await button('结束测试').click()
  await button('手机预览').click()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /钟声响了/)
})
