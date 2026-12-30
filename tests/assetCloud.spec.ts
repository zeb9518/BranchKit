import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { cloud } from '../server/cloud'

test('同桶换设备自动恢复节点图片，失败可重试，单改素材库触发自动同步', async ({ browser, baseURL }) => {
  test.setTimeout(45000)
  const objects = new Map<string, string>()
  let uploads = 0,
    broken = true,
    interrupt = true
  const bucket = {
    list: async () => [...objects.keys()],
    async get(k: string) {
      if (broken && k.startsWith('assets/chunks/')) return JSON.stringify('bad')
      return objects.get(k)!
    },
    async put(k: string, data: string) {
      objects.set(k, data)
      if (k.startsWith('assets/chunks/')) {
        uploads++
        if (interrupt) {
          interrupt = false
          throw Error('interrupted')
        }
      }
    },
  }
  const [a, b] = await Promise.all([browser.newPage(), browser.newPage()])
  const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
  const sync = async (p: Page) => {
    await button(p, '立即同步').click()
    await expect(p.locator('.feedback')).toContainText('素材库 1 个，图片 1 张')
  }
  try {
    for (const p of [a, b]) {
      const api = cloud(process.env.BRANCHKIT_TEST_HOME!, async () => bucket)
      await api({
        action: 'save',
        config: {
          provider: 'cos',
          bucket: 'example-1250000000',
          region: 'ap-guangzhou',
          prefix: 'branchkit',
          access: 'test',
          secret: 'TEST_ONLY',
          remember: false,
        },
      })
      await p.route('**/__branchkit/cloud', async (route) => {
        await route.fulfill({ json: await api(route.request().postDataJSON()) })
      })
      await p.goto(baseURL!)
      await expect(button(p, '已连接云存储')).toBeVisible()
    }
    await button(a, '素材库').click()
    await button(a, '新建素材库').click()
    await a.getByLabel('素材库名称').fill('山林')
    await button(a, '创建并选择项目').click()
    await button(a, '绑定 青云问道').click()
    await button(a, '绑定 人生选择器').click()
    await button(a, '完成').click()
    const input = a.waitForEvent('filechooser')
    await button(a, '导入场景').click()
    const buffer = readFileSync('public/wenxian/bg-library.webp')
    await (await input).setFiles({ name: '藏经阁.webp', mimeType: 'image/webp', buffer })
    await expect(button(a, '藏经阁')).toBeVisible()
    await button(a, '关闭素材库').click()
    await a.locator('.card.choice').click()
    await button(a, '从素材库选择').click()
    await button(a, '藏经阁').click()
    await expect(a.locator('.node-media')).toContainText('藏经阁')
    await button(a, '系统设置').click()
    await button(a, '立即同步').click()
    await expect(a.locator('.feedback')).toContainText('失败')
    expect(objects.size).toBe(1)
    await sync(a)
    expect(uploads).toBe(1)
    await button(b, '系统设置').click()
    await button(b, '立即同步').click()
    await expect(b.locator('.feedback')).toContainText('校验失败')
    await button(b, '关闭系统设置').click()
    await button(b, '素材库').click()
    await expect(b.locator('.art-shelf')).not.toContainText('山林')
    await button(b, '关闭素材库').click()
    broken = false
    await button(b, '系统设置').click()
    await sync(b)
    await b.reload()
    await b.locator('.card.choice').click()
    const img = b.locator('.node-media img')
    await expect(img).toBeVisible()
    expect(
      (await img.getAttribute('src')) === 'data:image/webp;base64,' + buffer.toString('base64'),
    ).toBe(true)
    expect(
      await b.evaluate(() => localStorage.getItem('branchkit.workspace.v1')!.includes('base64,')),
    ).toBe(false)
    await b.clock.install()
    await button(b, '系统设置').click()
    await b.getByLabel(/自动同步/).check()
    await button(b, '关闭系统设置').click()
    await button(b, '素材库').click()
    await expect(b.locator('.art-main')).toContainText('绑定项目 · 2')
    await button(b, '改名').click()
    await b.getByLabel('素材库名称').fill('林间藏书')
    const count = objects.size
    await button(b, '保存名称').click()
    await expect(b.locator('.art-shelf')).toContainText('林间藏书')
    await button(b, '关闭素材库').click()
    await b.clock.fastForward(61000)
    await expect.poll(() => objects.size).toBe(count + 1)
    await sync(a)
    await button(a, '关闭系统设置').click()
    await button(a, '素材库').click()
    await expect(a.locator('.art-shelf')).toContainText('林间藏书')
    expect(uploads).toBe(1)
  } finally {
    await a.close()
    await b.close()
  }
})
