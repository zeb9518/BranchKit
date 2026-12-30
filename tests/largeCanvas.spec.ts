import { expect, test } from '@playwright/test'
import { blank, block } from '../src/domain/graph'

test('大画布只挂载视野内的节点，适应画布和定位选中节点无需先访问整张图', async ({ page }) => {
  const project = blank('大画布', '')
  project.nodes = Array.from({ length: 120 }, (_, i) =>
    block(i === 0 ? 'start' : i === 119 ? 'end' : 'story', (i % 12) * 340, Math.floor(i / 12) * 210),
  )
  for (const [i, node] of project.nodes.entries()) {
    if (node.ports.length) node.ports[0].to = project.nodes[i + 1].id
  }
  await page.addInitScript((p) => {
    localStorage.setItem(
      'branchkit.workspace.v1',
      JSON.stringify({ state: { active: p.id, projects: [p] }, version: 0 }),
    )
  }, project)
  await page.goto('/')
  const cards = page.locator('.card')
  const start = page.locator('.card.start')
  const end = page.locator('.card.end')
  await expect(start).toBeInViewport()
  await expect(end).toHaveCount(0)
  await expect(page.locator('.canvas-title')).toContainText('120 个节点')

  await page.keyboard.press('m')
  await page.keyboard.press('f')
  await expect(cards).toHaveCount(120)
  await expect(end).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.react-flow__edge')).toHaveCount(110)
  await end.click({ modifiers: ['Shift'] })
  await page.keyboard.press('Shift+f')
  await expect(start).toHaveCount(0)
  await expect(end).toHaveClass(/selected/)
  await expect(end).toBeInViewport({ ratio: 0.99 })
})
