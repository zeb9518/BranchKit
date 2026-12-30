import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
test('独立图片库能跨项目绑定、备份、刷新后选用并在水墨试玩和导出中显示', async ({ page }) => {
  test.setTimeout(45000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?story=wenxian')
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  await button('素材库').click()
  await button('新建素材库').click()
  await page.getByLabel('素材库名称').fill('藏书楼')
  await button('创建并选择项目').click()
  await button('绑定 凡人问仙 · 水墨版').click()
  await button('绑定 青云问道').click()
  await button('完成').click()
  const file = async (name: string, file: string, source: string) => {
    const chooser = page.waitForEvent('filechooser')
    await button(name).click()
    await (
      await chooser
    ).setFiles({
      name: file + '.webp',
      mimeType: 'image/webp',
      buffer: readFileSync('public/wenxian/' + source + '.webp'),
    })
    await expect(button(file)).toBeVisible()
  }
  await file('导入场景', '独立藏书房', 'bg-library')
  await file('导入人物', '说书人', 'actor-elder')
  const backup = page.waitForEvent('download')
  await button('备份').click()
  const lib = JSON.parse(readFileSync(await (await backup).path(), 'utf8'))
  expect(lib.images).toHaveLength(2)
  await button('关闭素材库').click()
  await page.reload()
  await button(/分区 · 序章/).dblclick()
  await page.locator('.card.story .more').first().click()
  for (const name of ['独立藏书房', '说书人']) {
    await button('从素材库选择').click()
    await page
      .locator('.art-shelf')
      .getByRole('button', { name: /藏书楼/ })
      .click()
    await button(name).click()
    await expect(page.locator('.node-media')).toContainText(name)
  }
  await page.getByLabel('对白 · 每行一句').fill('说书人：纸上有字。')
  await button('从此处试玩').click()
  const f = page.frameLocator('.ink-preview iframe')
  await expect(f.locator('.scenery')).toHaveAttribute('src', lib.images[0].src)
  await expect(f.locator('.actor.speaking img')).toHaveAttribute('src', lib.images[1].src)
  await button('返回编排').click()
  await button('导出项目').click()
  const html = page.waitForEvent('download')
  await page.getByText('互动网页 HTML').click()
  const content = readFileSync(await (await html).path(), 'utf8')
  for (const image of lib.images) expect(content.includes(image.src)).toBeTruthy()
  await page.keyboard.press('Escape')
  await button('素材库').click()
  await page
    .locator('.art-shelf')
    .getByRole('button', { name: /藏书楼/ })
    .click()
  await button(/绑定项目 · 2/).click()
  await expect(button('解除绑定 凡人问仙 · 水墨版')).toBeDisabled()
  await button('解除绑定 青云问道').click()
  await expect(button('绑定 青云问道')).toBeVisible()
})
test('项目长列表的卡片不重叠，标题和工具栏留在可视区', async ({ page }) => {
  await page.goto('/?story=wenxian')
  await page.getByRole('button', { name: '全部项目' }).click()
  for (let i = 0; i < 5; i++) {
    await page.locator('.project-tile').first().getByLabel('复制').click()
    await page.locator('.hub-content .primary').click()
    await page.getByRole('button', { name: '全部项目', exact: true }).click()
  }
  for (const width of [1440, 700, 412, 340]) {
    await page.setViewportSize({ width, height: 714 })
    await expect(page.locator('.hub-toolbar')).not.toContainText('凡人问仙')
    const bounds = await page.locator('.hub-grid').evaluate((e) => ({
      scroll: e.scrollHeight > e.clientHeight,
      fits: [
        e,
        e.parentElement!,
        ...Array.from(e.querySelectorAll('.project-tile,.tile-map,.tile-tools')),
      ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      controls: Array.from(e.querySelectorAll('.project-tile')).every(
        (el) => el.clientHeight >= el.scrollHeight - 1,
      ),
    }))
    expect(bounds).toEqual({ scroll: true, fits: true, controls: true })
    await page.locator('.project-tile').last().scrollIntoViewIfNeeded()
    await expect(page.locator('.hub-toolbar')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: '关闭项目面板' })).toBeInViewport({ ratio: 1 })
  }
})

test('侧栏与窄屏横排保留间距，素材备份可在新库恢复并预览', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '素材库', exact: true }).click()
  for (const width of [1280, 412]) {
    await page.setViewportSize({ width, height: 760 })
    const gap = await page.locator('.art-shelf').evaluate((e) => {
      const [a, b] = [...e.children].map((child) => child.getBoundingClientRect())
      return Math.max(b.top - a.bottom, b.left - a.right)
    })
    expect(gap).toBeGreaterThanOrEqual(14)
  }
  const image = readFileSync('public/wenxian/bg-market.webp').toString('base64')
  const lib = {
    id: crypto.randomUUID(),
    name: '市集',
    images: [
      {
        id: crypto.randomUUID(),
        kind: 'background',
        src: 'data:image/webp;base64,' + image,
        name: '春日市集',
      },
    ],
  }
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '恢复备份' }).click()
  await (
    await chooser
  ).setFiles({
    name: '市集.branchkit-assets.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(lib)),
  })
  await page.getByRole('button', { name: '春日市集' }).click()
  await expect(page.getByRole('img', { name: '春日市集' })).toBeVisible()
})
