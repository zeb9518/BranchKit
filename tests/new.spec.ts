import { test, expect, type Page } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { demo } from '../src/domain/graph'
import { toFile } from '../src/domain/projectFile'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
test('项目面板可备份、导入副本、删除所有项目、恢复、永久删除', async ({ page }) => {
  await page.goto('/')
  await button(page, '导出项目').click()
  const download = page.waitForEvent('download')
  await page.locator('.format').first().click()
  const path = await (await download).path()
  await button(page, '返回项目列表').click()
  await expect(page.locator('.project-tile.current')).toContainText('青云问道')
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.project-btn')).toHaveText('青云问道 (2)')
  await button(page, '全部项目').click()
  for (let i = 3; i > 0; i--) {
    await expect(page.locator('.project-tile')).toHaveCount(i)
    await page.locator('.project-tile.current [title=删除项目]').click()
    await button(page, '移入回收站').click()
  }
  await page.reload()
  await expect(page.locator('.hub-empty')).toContainText('还没有项目')
  await button(page, '回收站 3').click()
  await button(page, '永久删除').first().click()
  await button(page, '确认永久删除').click()
  await expect(page.locator('.project-tile')).toHaveCount(2)
  await button(page, '恢复').first().click()
  await expect(page.locator('.card')).toHaveCount(7)
})
test('分区、下拉选择、提前结局和持久化', async ({ page }) => {
  await page.goto('/')
  await page.locator('.card.story').click()
  await button(page, '创建分区').click()
  await page.getByLabel('分区名称').fill('学徒')
  await button(page, '保存分区').click()
  await expect(page.locator('.stage-label')).toContainText('学徒')
  await button(page, '提前结局').click()
  await page.getByRole('option', { name: '新建结局节点' }).click()
  await page.getByLabel('触发概率').fill('100')
  await page.reload()
  await expect(page.locator('.branch.risk')).toContainText('100%')
  await expect(page.locator('.stage-label')).toContainText('2 节点')
  await page.getByTitle('编辑分区').click()
  await button(page, '解散分区').click()
  await expect(page.locator('.stage-label')).toHaveCount(0)
  await page.locator('.card.condition').click()
  await expect(page.locator('select')).toHaveCount(0)
  await button(page, '判断条件').click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(button(page, '判断条件')).toContainText('大于')
  await button(page, '项目变量').click()
  await page.getByRole('option').last().click()
  await expect(button(page, '项目变量')).toContainText('悟性')
  await button(page, '关闭').click()
  await page.locator('.library-item').filter({ hasText: '随机分支' }).click()
  await page.locator('.target-line button').first().click()
  await page.getByRole('combobox').fill('散修')
  await page.keyboard.press('Enter')
  await expect(page.locator('.target-line button').first()).toContainText('散修之路')
})
test('手机切换尺寸保留进度，点按到达结局，可重新开始', async ({ page }) => {
  await page.goto('/')
  await button(page, '手机预览').click()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /山门抉择/)
  const tap = async (offset: number) => {
    await page.locator('iframe').evaluate(
      (el) =>
        new Promise<void>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              el.getBoundingClientRect()
              done()
            }),
          ),
        ),
    )
    const b = (await page.locator('iframe').boundingBox())!
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * (1 - offset))
  }
  await expect(page.locator('.hub')).toHaveCount(0)
  await tap(0.25)
  await expect(canvas).toHaveAttribute('aria-label', /故人引荐/)
  await button(page, 'Android').click()
  await expect(canvas).toHaveAttribute('width', '360')
  await expect(canvas).toHaveAttribute('aria-label', /故人引荐/)
  await tap(0.11)
  await expect(canvas).toHaveAttribute('aria-label', /拜入仙门/)
  await tap(0.11)
  await expect(canvas).toHaveAttribute('aria-label', /山门抉择/)
  await tap(0.11)
  await expect(canvas).toHaveAttribute('aria-label', /散修之路/)
  await button(page, '重新试玩').click()
  await expect(canvas).toHaveAttribute('aria-label', /山门抉择/)
})
test('长对白和多选项可以翻到最后一个出口', async ({ page }) => {
  const p = demo()
  const n = p.nodes[1]
  n.text = '长对白。'.repeat(95) + '终点'
  for (let i = 4; i < 12; i++) n.ports.push({ id: 'opt' + i, label: '回答' + i, to: p.nodes[5].id })
  await page.goto('/')
  await button(page, '全部项目').click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'long.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(toFile(p))),
  })
  await button(page, '手机预览').click()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /长对白/)
  for (let i = 0; i < 15; i++) {
    if ((await canvas.getAttribute('aria-label'))?.includes('回答11')) break
    const b = (await page.locator('iframe').boundingBox())!
    await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.892)
  }
  await expect(canvas).toHaveAttribute('aria-label', /终点.*回答11/)
})
test('MCP 创建、编辑器接收、校验、分支回放、交接包导出', async ({ page }) => {
  const client = new Client({ name: 'test', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--experimental-strip-types', 'server/mcp.ts'],
    env: { BRANCHKIT_HOME: process.env.BRANCHKIT_TEST_HOME! },
  })
  await client.connect(transport)
  try {
    async function call(name: string, args: Record<string, unknown> = {}) {
      const r = await client.callTool({ name: 'branchkit_' + name, arguments: args })
      const text = (r.content as { text: string }[])[0].text
      expect(r.isError, text).toBeFalsy()
      return JSON.parse(text)
    }
    await page.goto('/')
    await button(page, '全部项目').click()
    await expect(page.locator('.hub-status')).toContainText('本地 MCP 通道可用')
    expect((await call('list')).length).toBe(2)
    const { projectId } = await call('create', {
      name: '河谷',
      nodes: [
        { kind: 'start', id: 's', title: '开始', ports: [{ to: 'q' }] },
        {
          kind: 'story',
          id: 'q',
          title: '山路',
          speaker: '老李',
          text: '水位涨了',
          stage: '春季',
          ports: [{ to: 'a' }],
          risk: { chance: 20, to: 'b' },
        },
        { kind: 'end', id: 'a', title: '回家' },
        { kind: 'end', id: 'b', title: '失足' },
      ],
    })
    await expect(page.locator('.tile-main').filter({ hasText: '河谷' })).toBeVisible({ timeout: 6500 })
    await page.locator('.tile-main').filter({ hasText: '河谷' }).click()
    await page.reload()
    await expect(page.locator('.branch.risk')).toHaveCount(1)
    expect((await call('get', { projectId })).project.nodes[1].stage).toBe('春季')
    expect(await call('validate', { projectId })).toEqual([])
    expect((await call('play', { projectId, draws: [0] })).trace.at(-1).id).toBe('b')
    expect((await call('play', { projectId, draws: [0.25] })).trace.at(-1).id).toBe('a')
    expect((await call('assets', { projectId })).assets).toHaveLength(4)
    const { path } = await call('export', { projectId, format: 'handoff' })
    const files = unzipSync(await readFile(path))
    expect(strFromU8(files['script.md'])).toContain('提前结局 20%')
    expect(strFromU8(files['source/player.js'])).toContain('canvas')
  } finally {
    await client.close()
  }
})
test('从画布预览按 Esc 和点遮罩直接返回画布，从列表预览保留列表', async ({ page }) => {
  await page.goto('/')
  for (const escape of [true, false]) {
    await button(page, '手机预览').click()
    await expect(page.locator('.preview-dialog')).toBeVisible()
    await expect(page.locator('.hub')).toHaveCount(0)
    if (escape) await page.keyboard.press('Escape')
    else await page.mouse.click(20, 20)
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await button(page, '全部项目').click()
  await button(page, '预览').first().click()
  await expect(page.locator('.preview-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.preview-dialog')).toHaveCount(0)
  await expect(page.locator('.hub')).toBeVisible()
})
test('深色设置持久化、跟随系统，云端参数只提交给本机服务', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await button(page, '系统设置').click()
  await button(page, '深色').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, '系统设置').click()
  await button(page, '跟随系统').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, '阿里云 OSS').click()
  await page.getByLabel('AccessKey Secret').fill('TEST_ONLY_123')
  await button(page, '测试连接').click()
  await expect(page.getByRole('status').filter({ hasText: '请检查存储桶名' })).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('TEST_ONLY_123')
  await button(page, '腾讯云 COS').click()
  await expect(page.getByLabel('SecretKey')).toHaveValue('')
})

test('双端同步编辑、回收站、恢复和永久删除，刷新可继续同步', async ({ browser }) => {
  test.setTimeout(35000)
  const { cloud } = await import('../server/cloud')
  const objects = new Map<string, string>()
  const bucket = {
    list: async () => [...objects.keys()],
    remove: async (key: string) => {
      objects.delete(key)
    },
    get: async (key: string) => objects.get(key)!,
    put: async (key: string, data: string) => {
      objects.set(key, data)
    },
  }
  const pages = await Promise.all([browser.newPage(), browser.newPage()])
  try {
    for (const p of pages) {
      const remote = cloud(process.env.BRANCHKIT_TEST_HOME!, async () => bucket)
      await p.route('**/__branchkit/cloud', async (route) => {
        await route.fulfill({ json: await remote(route.request().postDataJSON()) })
      })
      await p.goto('http://127.0.0.1:5185/')
      await button(p, '系统设置').click()
      await p.getByLabel('存储桶名称').fill('example-1250000000')
      await p.getByLabel('地域').fill('ap-guangzhou')
      await p.getByLabel('SecretId').fill('test')
      await p.getByLabel('SecretKey').fill('TEST_ONLY')
      await button(p, '测试连接').click()
      await expect(p.locator('.feedback')).toContainText('点击「保存配置」启用此连接')
      await expect(p.locator('header .cloud-status')).toHaveText('未连接云存储')
      await button(p, '保存配置').click()
      await expect(p.locator('header .cloud-status')).toHaveText('已连接云存储')
      await button(p, '立即同步').click()
      await expect(p.locator('.feedback')).toContainText('已上传')
      await button(p, '关闭系统设置').click()
    }
    expect(objects.size).toBe(2)
    const [a, b] = pages
    await button(a, '系统设置').click()
    await a.getByLabel(/自动同步/).check()
    await button(a, '断开连接').click()
    await button(a, '确认断开').click()
    await expect(a.locator('.cloud-status')).toHaveText('云存储已断开')
    await a.reload()
    await button(a, '云存储已断开').click()
    await expect(a.locator('.bucket-status')).toContainText('example-1250000000')
    await button(a, '重新连接').click()
    await expect(a.getByLabel(/自动同步/)).toBeChecked()
    await button(a, '关闭系统设置').click()
    expect(objects.size).toBe(2)
    await a.locator('.card.choice').click()
    await a.getByLabel('节点名称').fill('跨端问道')
    await button(a, '系统设置').click()
    await button(a, '立即同步').click()
    await expect(a.locator('.feedback')).toContainText('已上传 1 个')
    await button(b, '系统设置').click()
    await button(b, '立即同步').click()
    await expect(b.locator('.feedback')).toContainText('已下载 1 个')
    await b.reload()
    await expect(b.locator('.card.choice')).toContainText('跨端问道')
    async function syncPage(p: Page, text: string) {
      await button(p, '系统设置').click()
      await button(p, '立即同步').click()
      await expect(p.locator('.feedback')).toContainText(text)
      await button(p, '关闭系统设置').click()
    }
    await button(a, '关闭系统设置').click()
    await a.clock.install()
    await button(a, '全部项目').click()
    await a.locator('.project-tile.current [title=删除项目]').click()
    await expect(a.locator('.hub-content')).toContainText('其他设备')
    await button(a, '移入回收站').click()
    await a.reload()
    await expect(a.locator('.cloud-status')).toHaveText('已连接云存储')
    const inTrash = () => [...objects.keys()].some((k) => k.endsWith('.trash'))
    await a.clock.fastForward(45000)
    expect(inTrash()).toBe(false)
    await a.clock.fastForward(16000)
    await expect.poll(inTrash).toBe(true)
    await expect(a.locator('.cloud-status')).toHaveText('已连接云存储')
    await syncPage(b, '移入回收站 1 个')
    await button(b, '全部项目').click()
    await button(b, '回收站 1').click()
    await button(b, '恢复').click()
    await button(b, '关闭项目面板').click()
    await expect(b.locator('.hub')).toHaveCount(0)
    await syncPage(b, '已上传 1 个')
    await syncPage(a, '已下载 1 个')
    await button(a, '全部项目').click()
    await a.locator('.project-tile').filter({ hasText: '青云问道' }).locator('[title=删除项目]').click()
    await button(a, '移入回收站').click()
    await button(a, '回收站 1').click()
    await button(a, '永久删除').click()
    await expect(a.locator('.hub-content')).toContainText('历史快照')
    await button(a, '确认永久删除').click()
    await a.reload()
    await syncPage(a, '永久删除 1 个')
    await syncPage(b, '永久删除 1 个')
    await button(b, '全部项目').click()
    await expect(b.locator('.project-tile')).toHaveCount(1)
    await expect(button(b, '回收站 0')).toBeVisible()
    expect([...objects.values()].some((body) => body.includes('跨端问道'))).toBe(false)
  } finally {
    for (const p of pages) await p.close()
  }
})

test('顶栏展示云存储连接、同步和重试状态，本地仅提示失败', async ({ page }) => {
  const config = {
    provider: 'cos',
    bucket: 'test-1250000000',
    region: 'ap-guangzhou',
    prefix: 'branchkit',
    remember: false,
    target: 'test',
  }
  let finishSync!: () => void
  const pause = new Promise<void>((done) => {
    finishSync = done
  })
  let attempts = 0
  await page.route('**/__branchkit/cloud', async (route) => {
    const { action, payload } = route.request().postDataJSON()
    if (action === 'sync' && attempts++ === 0) {
      await pause
      return route.fulfill({ json: { error: '同步失败，请重试' } })
    }
    if (action === 'sync')
      return route.fulfill({ json: { ...payload, uploaded: 1, downloaded: 0, conflicts: 0 } })
    return route.fulfill({
      json: { config: action === 'forget' ? null : { ...config, paused: action === 'disconnect' } },
    })
  })
  await page.goto('/')
  const status = page.locator('header .cloud-status')
  await expect(status).toHaveText('已连接云存储')
  await expect(status).toHaveAttribute('title', /腾讯云 COS.*尚未同步/)
  await expect(page.locator('header')).not.toContainText('已保存至本地')
  await status.click()
  await button(page, '立即同步').click()
  await expect(status).toHaveText('云端同步中')
  finishSync()
  await expect(status).toHaveText('云端同步失败')
  await button(page, '立即同步').click()
  await expect(status).toHaveAttribute('title', /上次同步/)
  await expect(status).toHaveText('已连接云存储')
  await button(page, '断开连接').click()
  await expect(status).toHaveText('已连接云存储')
  await button(page, '取消').click()
  await button(page, '断开连接').click()
  await button(page, '确认断开').click()
  await expect(status).toHaveText('云存储已断开')
  await expect(page.locator('.bucket-status')).toContainText(config.bucket)
  await expect(button(page, '立即同步')).toHaveCount(0)
  await button(page, '重新连接').click()
  await expect(status).toHaveText('已连接云存储')
  await button(page, '断开连接').click()
  await button(page, '确认断开').click()
  await button(page, '忘记配置').click()
  await page.keyboard.press('Escape')
  await expect(button(page, '重新连接')).toBeVisible()
  await button(page, '忘记配置').click()
  await button(page, '确认忘记').click()
  await expect(status).toHaveText('未连接云存储')
  await button(page, '关闭系统设置').click()
  await page.evaluate(() => window.dispatchEvent(new Event('save-error')))
  await expect(status).toHaveText('本地保存失败')
  await page.evaluate(() => window.dispatchEvent(new Event('saved')))
  await expect(status).toHaveText('未连接云存储')
  await page.setViewportSize({ width: 960, height: 740 })
  await expect(status).toBeVisible()
  await status.click()
  await expect(page.locator('.hub.system')).toBeVisible()
})

test('腾讯云默认域名自动填入桶名与地域，404 提示可直接修正后重试', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/__branchkit/cloud', async (route) => {
    const { action, config } = route.request().postDataJSON()
    if (action === 'status') return route.fulfill({ json: { config: null } })
    calls.push(config.bucket + ' ' + config.region)
    await route.fulfill({
      json:
        config.region === 'ap-beijing'
          ? { count: 0 }
          : {
              error:
                '腾讯云 COS · 列举同步目录失败（GetBucket / HTTP 404 / NoSuchBucket）。未找到存储桶，请核对完整桶名和所属地域。',
            },
    })
  })
  await page.goto('/')
  await button(page, '系统设置').click()
  const bucket = page.getByLabel('存储桶名称')
  await bucket.fill('test-1250000000')
  await page.getByLabel('地域').fill('ap-guangzhou')
  await button(page, '测试连接').click()
  await expect(page.locator('.feedback')).toContainText('NoSuchBucket')
  await bucket.fill('https://test-1250000000.cos.ap-beijing.myqcloud.com/')
  await expect(bucket).toHaveValue('test-1250000000')
  await expect(page.getByLabel('地域')).toHaveValue('ap-beijing')
  await expect(page.locator('.endpoint-hint')).toContainText(
    'test-1250000000.cos.ap-beijing.myqcloud.com',
  )
  await button(page, '测试连接').click()
  await expect(page.locator('.feedback')).toContainText('目录访问测试通过')
  expect(calls).toEqual(['test-1250000000 ap-guangzhou', 'test-1250000000 ap-beijing'])
})

test('人生分区示例移至操作指南，每次创建独立副本', async ({ page }) => {
  await page.goto('/')
  await button(page, '全部项目').click()
  await expect(page.locator('.hub-toolbar')).not.toContainText('人生分区示例')
  await button(page, '关闭项目面板').click()
  await button(page, '操作指南').click()
  await button(page, '从人生分区示例新建项目').click()
  await expect(page.locator('.project-btn')).toHaveText('人生选择器 (2)')
  await button(page, '展开全部').click()
  await expect(page.locator('.stage-label')).toHaveCount(2)
  await expect(page.locator('.branch.risk')).toContainText('15%')
  await button(page, '全部项目').click()
  await expect(page.locator('.project-tile')).toHaveCount(3)
})

test('自动同步在最后一次修改 1 分钟后只执行一次，刷新保留进度，手动同步取消等待', async ({ page }) => {
  const config = {
    provider: 'cos',
    bucket: 'example-1250000000',
    region: 'ap-guangzhou',
    prefix: 'branchkit',
    remember: true,
    target: 'demo',
    paused: false,
  }
  let calls = 0
  await page.clock.install()
  await page.route('**/__branchkit/cloud', async (route) => {
    const { action, payload } = route.request().postDataJSON()
    if (action === 'status') return route.fulfill({ json: { config } })
    if (action !== 'sync') throw Error('意外操作 ' + action)
    calls++
    return route.fulfill({ json: { ...payload, uploaded: 1, downloaded: 0, conflicts: 0 } })
  })
  await page.goto('/')
  await button(page, '系统设置').click()
  await page.getByLabel(/自动同步/).check()
  await button(page, '关闭系统设置').click()
  await button(page, '对齐吸附').click()
  await page.clock.fastForward(180000)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.locator('.card.choice').click()
  expect(calls).toBe(0)
  await page.getByLabel('节点名称').fill('修改一')
  await page.clock.fastForward(42000)
  await page.getByLabel('节点名称').fill('修改二')
  await page.clock.fastForward(42000)
  await page.reload()
  await expect(page.locator('.cloud-status')).toHaveText('已连接云存储')
  await page.clock.fastForward(12000)
  expect(calls).toBe(0)
  await page.clock.fastForward(7000)
  await expect.poll(() => calls).toBe(1)
  await expect(page.locator('.cloud-status')).toHaveAttribute('title', /上次同步/)
  await page.clock.fastForward(300000)
  await page.locator('.card.choice').click()
  expect(calls).toBe(1)
  await page.getByLabel('节点名称').fill('手动同步')
  await button(page, '系统设置').click()
  await button(page, '立即同步').click()
  await expect(page.locator('.feedback')).toContainText('已上传 1 个')
  await button(page, '关闭系统设置').click()
  await page.clock.fastForward(90000)
  await page.getByLabel('节点名称').fill('已关闭自动同步')
  await button(page, '系统设置').click()
  await page.getByLabel(/自动同步/).uncheck()
  await button(page, '关闭系统设置').click()
  await page.clock.fastForward(120000)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.locator('.cloud-status')).toHaveText('已连接云存储')
  expect(calls).toBe(2)
})

test('设置里的 MCP 指南能核对当前项目、复制跨仓库命令，并保留设置草稿', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          sessionStorage.setItem('copied', text)
        },
      },
    })
  })
  const copied = () => page.evaluate(() => sessionStorage.getItem('copied'))
  await page.goto('/')
  await button(page, '系统设置').click()
  await page.getByLabel('地域').fill('ap-shanghai')
  await button(page, 'MCP 接入').click()
  const guide = page.locator('.mcp-guide')
  await expect(guide.getByRole('status')).toHaveText('本机桥接正常')
  await expect(guide).toContainText('.codex/config.toml')
  await expect(button(page, '复制安装命令')).toHaveCount(0)
  await button(page, '复制检查命令').click()
  expect(await copied()).toBe('codex mcp get branchkit')
  await expect(guide).toContainText('青云问道 · 7 个节点')
  await expect(guide).not.toContainText('branchkit-cultivation')
  await button(page, '复制验证指令').click()
  expect(await copied()).toMatch(/branchkit_list.*branchkit-cultivation/)
  await button(page, '跨仓库使用').click()
  await button(page, '复制安装命令').click()
  expect(await copied()).toBe(
    'codex mcp add branchkit -- "$(command -v node)" --experimental-strip-types "$PWD/server/mcp.ts"',
  )
  await expect(button(page, '复制创作指令')).not.toBeVisible()
  await guide.getByText('示例 · 创建与回放剧本').click()
  await button(page, '复制创作指令').click()
  expect(await copied()).toMatch(/branchkit_create.*branchkit_validate.*branchkit_play/)
  await guide.getByText('可用工具', { exact: false }).click()
  await expect(guide.locator('dt')).toHaveCount(8)
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('地域')).toHaveValue('ap-shanghai')
  await button(page, '关闭系统设置').click()
})

test('本地桥接不可用时，MCP 指南显示排查方法，拒绝剪贴板权限时能手动复制', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.route('**/__branchkit/local', (route) => route.abort())
  await page.goto('/')
  await button(page, '系统设置').click()
  await button(page, '深色').click()
  await button(page, 'MCP 接入').click()
  const guide = page.locator('.mcp-guide')
  await expect(guide.getByRole('status')).toHaveText('本机桥接未就绪')
  await expect(guide.locator('.mcp-warning')).toContainText('pnpm dev')
  await button(page, '复制验证指令').click()
  await expect(button(page, '复制验证指令')).toHaveText('请手动复制')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('branchkit_list')
  await button(page, '返回系统设置').click()
  await expect(button(page, '深色')).toHaveAttribute('aria-pressed', 'true')
})

test('支持钥匙串时默认加密保存，设置中允许改为仅本次使用', async ({ page }) => {
  let remember: boolean | undefined
  await page.route('**/__branchkit/cloud', (route) => {
    const { action, config } = route.request().postDataJSON()
    if (action === 'status') return route.fulfill({ json: { config: null, canRemember: true } })
    if (action !== 'save') throw Error('意外的云端请求')
    remember = config.remember
    return route.fulfill({
      json: {
        config: {
          provider: 'cos',
          bucket: 'example-1250000000',
          region: 'ap-guangzhou',
          prefix: 'branchkit',
          remember,
          paused: false,
          target: 'demo',
        },
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.cloud-status')).toHaveText('未连接云存储')
  await button(page, '系统设置').click()
  const checkbox = page.getByLabel('在本机加密保存密钥')
  await expect(checkbox).toBeChecked()
  await page.getByLabel('SecretKey').fill('LOCAL_ONLY_FAKE')
  await button(page, '保存配置').click()
  await expect(page.locator('.bucket-status')).toContainText('本机已加密保存')
  expect(remember).toBe(true)
  await button(page, '更换配置').click()
  await expect(page.getByLabel('SecretKey')).toHaveValue('')
  await checkbox.uncheck()
  await button(page, '保存配置').click()
  await expect(page.locator('.bucket-status')).toContainText('仅本次服务会话')
  expect(remember).toBe(false)
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('LOCAL_ONLY_FAKE')
})
