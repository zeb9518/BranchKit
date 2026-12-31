import { pathToFileURL } from 'node:url'
import { test, expect, type Page } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { demo } from './fixture.ts'
import { type Project } from '../src/domain/graph.ts'
import { toFile } from '../src/domain/projectFile'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function open(page: Page, p: Project) {
  await page.goto('/')
  await button(page, '全部项目').click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'branches.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(toFile(p))),
  })
  await expect(page.locator('.project-btn')).toHaveText('测试项目甲 (2)')
}

test('随机分支可以设置百分比，自动补足、校验、均分与刷新持久化', async ({ page }) => {
  const p = demo()
  p.nodes[1].kind = 'random'
  await open(page, p)
  const branch = page.locator('.card.random')
  await branch.click()
  await page.getByLabel('分支 1 概率').fill('70')
  await expect(branch.locator('.branch-info')).toHaveText(['70%', '15%', '15%'])
  await page.getByLabel('分支 2 概率').fill('35')
  await expect(page.getByRole('alert')).toContainText('减少 5%')
  await button(page, '校验').click()
  await expect(page.locator('.issue')).toContainText('超过 100%')
  await button(page, '关闭').click()
  await branch.click()
  await button(page, '恢复均分').click()
  await expect(branch.locator('.branch-info')).toHaveText(['33.33%', '33.33%', '33.33%'])
  await page.getByLabel('分支 3 概率').fill('100')
  await page.reload()
  await expect(branch.locator('.branch-info')).toHaveText(['0%', '0%', '100%'])
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await expect(page.locator('.timeline')).toContainText('增加数值')
  await expect(page.locator('.type-label')).toContainText('第二结局')
})

test('限时选择可指定默认项，暂停后按剩余秒数继续，玩家主动选择取消超时', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.locator('.card.choice').click()
  await page.getByRole('switch', { name: '限时选择' }).click()
  await page.getByLabel('时限（秒）').fill('6')
  await button(page, '超时默认选项').click()
  await page.getByRole('option', { name: /修改数值/ }).click()
  await page.reload()
  await expect(page.locator('.card.choice .branch-info')).toHaveText('6s 默认')
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await expect(page.locator('.choice-countdown')).toContainText('修改数值')
  await page.clock.fastForward(2300)
  await expect(page.getByRole('timer')).toHaveText('4 秒')
  await button(page, '暂停计时').click()
  await page.clock.fastForward(20000)
  await expect(page.getByRole('timer')).toHaveText('4 秒')
  await button(page, '继续计时').click()
  await page.clock.fastForward(4000)
  await expect(page.locator('.timeline')).toContainText('超时 · 修改数值')
  await expect(page.locator('.value').first()).toContainText('60')
  await button(page, '重新开始').click()
  await button(page, '开始试玩').click()
  await button(page, '进入剧情').click()
  await page.clock.fastForward(12000)
  await expect(page.locator('.type-label')).toContainText('第一结局')
  await expect(page.locator('.timeline')).not.toContainText('超时')
})

test('手机预览长问题显示选项才计时，切换设备不重置，超时执行指定出口', async ({ page }) => {
  await page.clock.install()
  const p = demo(),
    n = p.nodes[1]
  n.timeout = { seconds: 6, portId: n.ports[2].id }
  n.text = '这是一个需要翻页的问题。'.repeat(28)
  await open(page, p)
  await button(page, '手机预览').click()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /翻页/)
  await page.clock.fastForward(12000)
  await expect(canvas).not.toHaveAttribute('aria-label', /超时选择/)
  for (let i = 0; i < 6; i++) {
    if ((await canvas.getAttribute('aria-label'))?.includes('超时选择')) break
    await canvas.dispatchEvent('pointerup', { clientX: 196, clientY: 767, button: 0 })
  }
  await expect(canvas).toHaveAttribute('aria-label', /6 秒 · 超时选择 修改数值/)
  await page.clock.fastForward(2100)
  await expect(canvas).toHaveAttribute('aria-label', /4 秒/)
  await button(page, 'Android').click()
  await expect(canvas).toHaveAttribute('width', '360')
  await page.clock.fastForward(4200)
  await expect(canvas).toHaveAttribute('aria-label', /第二结局/)
})

test('节点库可直接添加限时选择，关闭计时后保留选项', async ({ page }) => {
  await page.goto('/')
  await page.locator('.library-item').filter({ hasText: '限时选择' }).click()
  const toggle = page.getByRole('switch', { name: '限时选择' })
  await expect(toggle).toBeChecked()
  await expect(page.getByLabel('时限（秒）')).toHaveValue('10')
  await expect(button(page, '超时默认选项')).toContainText('A · 选项 1')
  await toggle.click()
  await expect(page.getByLabel('时限（秒）')).toHaveCount(0)
  await expect(page.getByLabel('节点名称')).toHaveValue('选项分支')
  await page.getByLabel('节点名称').fill('逃离山门')
  await toggle.click()
  await expect(page.getByLabel('节点名称')).toHaveValue('逃离山门')
  await expect(page.getByLabel('选项 1', { exact: true })).toHaveValue('选项 1')
})

type Call = (name: string, args: Record<string, unknown>) => Promise<any>
const mcpTest = test.extend<{ call: Call }>({
  call: async ({}, use, testInfo) => {
    const client = new Client({ name: 'branch-test', version: '1' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--experimental-strip-types', 'server/mcp.ts'],
      env: { BRANCHKIT_HOME: testInfo.outputPath('mcp') },
    })
    await client.connect(transport)
    try {
      async function call(name: string, args: Record<string, unknown>) {
        const result = await client.callTool({ name: 'branchkit_' + name, arguments: args })
        const text = (result.content as { text: string }[])[0].text
        expect(result.isError, text).toBeFalsy()
        return JSON.parse(text)
      }
      await use(call)
    } finally {
      await client.close()
    }
  },
})

mcpTest('MCP 回放两条路线，导出 HTML 后超时仍按配置抽取分支', async ({ page, call }) => {
  const { projectId } = await call('create', {
    name: '倒计时',
    nodes: [
      { kind: 'start', id: 's', title: '开始', ports: [{ to: 'q' }] },
      {
        kind: 'choice',
        id: 'q',
        title: '选择',
        text: '出发吗',
        timeout: { seconds: 3, defaultOption: 2 },
        ports: [{ to: 'a' }, { to: 'r' }],
      },
      { kind: 'random', id: 'r', title: '机遇', ports: [{ to: 'a', probability: 12.5 }, { to: 'b' }] },
      { kind: 'end', id: 'a', title: '出发' },
      { kind: 'end', id: 'b', title: '留守' },
    ],
  })
  expect((await call('play', { projectId })).timeout).toEqual({ seconds: 3, defaultOption: 2 })
  expect((await call('play', { projectId, choices: [0], draws: [0.125] })).trace.at(-1).id).toBe('b')
  expect((await call('play', { projectId, choices: [0], draws: [0.12] })).trace.at(-1).id).toBe('a')
  const { path } = await call('export', { projectId, format: 'html' })
  await page.clock.install()
  await page.addInitScript(() => {
    Math.random = () => 0.25
  })
  await page.goto(pathToFileURL(path).href)
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /3 秒 · 超时选择 选项 2/)
  await page.clock.fastForward(3100)
  await expect(canvas).toHaveAttribute('aria-label', /留守/)
})

mcpTest('MCP 与离线 HTML 使用相同的可见选项编号和超时选择', async ({ page, call }) => {
  const rule = { variable: 'energy', op: '≥', value: 60 }
  const { projectId } = await call('create', {
    name: '入山',
    variables: [{ id: 'energy', name: '灵力', value: 50 }],
    nodes: [
      { kind: 'start', id: 's', title: '开始', ports: [{ to: 'q' }] },
      {
        kind: 'choice',
        id: 'q',
        title: '进山',
        text: '前路有阻',
        timeout: { seconds: 3, defaultOption: 1 },
        ports: [
          { to: 'a', label: '御剑', condition: { ...rule, unmet: 'hide' } },
          { to: 'a', label: '破阵', condition: { ...rule, unmet: 'disable' } },
          { to: 'b', label: '绕路' },
        ],
      },
      { kind: 'end', id: 'a', title: '登顶' },
      { kind: 'end', id: 'b', title: '入谷' },
    ],
  })
  const waiting = await call('play', { projectId })
  expect(waiting.options).toEqual(['破阵', '绕路'])
  expect(waiting.disabledOptions).toEqual([{ option: 1, reason: '需要灵力 ≥ 60（当前 50）' }])
  expect(waiting.timeout.defaultOption).toBe(2)
  for (const choice of [2, 0])
    expect((await call('play', { projectId, choices: [choice] })).trace.at(-1).id).toBe('b')
  const { path } = await call('export', { projectId, format: 'html' })
  await page.clock.install()
  await page.goto(pathToFileURL(path).href)
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /超时选择 绕路.*破阵（不可选）/)
  await expect(canvas).not.toHaveAttribute('aria-label', /御剑/)
  await page.clock.fastForward(3100)
  await expect(canvas).toHaveAttribute('aria-label', /入谷/)
})

test('编辑属性条件、阻止误删引用、刷新后按置灰和隐藏规则试玩', async ({ page }) => {
  await page.goto('/')
  await page.locator('.card.choice').click()
  const rows = page.locator('.port-config')
  const first = rows.nth(0),
    second = rows.nth(1)
  await first.getByText('添加条件').click()
  await first.getByLabel('项目变量').click()
  await page.getByRole('option', { name: /悟性/ }).click()
  await first.getByLabel('比较方式').click()
  await page.getByRole('option', { name: /^> 大于$/ }).click()
  await first.getByLabel('触发数值').fill('8')
  await second.getByText('添加条件').click()
  await second.getByLabel('触发数值').fill('60')
  await second.getByText('隐藏').click()
  await page.reload()
  await expect(page.locator('.branch-gate')).toHaveText(['悟性 > 8', '灵力 ≥ 60'])
  await page.locator('.var').filter({ hasText: '悟性' }).click()
  await page.getByTitle('删除变量').click()
  await expect(page.getByRole('alert')).toContainText('仍有节点使用')
  await button(page, '取消').click()
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await expect(page.locator('.answer')).toHaveCount(2)
  await expect(page.locator('.answer').first()).toBeDisabled()
  await expect(page.locator('.answer').first()).toContainText('需要悟性 > 8（当前 8）')
  await expect(button(page, '判断条件')).toHaveCount(0)
  await button(page, '修改数值').click()
  await expect(page.locator('.type-label')).toContainText('第二结局')
  await button(page, '关闭').click()
  await page.locator('.card.choice').click()
  await first.getByLabel('移除条件').click()
  await expect(page.locator('.branch-gate')).toHaveText(['灵力 ≥ 60'])
})

test('手机预览不能点击置灰项，隐藏默认项不泄露，超时选首个可用项', async ({ page }) => {
  const p = demo(),
    n = p.nodes[1]
  const rule = { variable: p.variables[0].id, op: '≥' as const, value: 60 }
  n.ports[0].condition = { ...rule, unmet: 'hide' }
  n.ports[1].condition = { ...rule, unmet: 'disable' }
  n.timeout = { seconds: 2, portId: n.ports[0].id }
  await open(page, p)
  await button(page, '手机预览').click()
  const canvas = page.frameLocator('iframe').locator('canvas')
  await expect(canvas).toHaveAttribute(
    'aria-label',
    /超时选择 修改数值.*判断条件（不可选）需要灵力 ≥ 60/,
  )
  await expect(canvas).not.toHaveAttribute('aria-label', /进入剧情/)
  await canvas.dispatchEvent('pointerup', { clientX: 196, clientY: 718, button: 0 })
  await expect(canvas).toHaveAttribute('aria-label', /选择路径/)
  await expect(canvas).toHaveAttribute('aria-label', /第二结局/)
})

test('全部隐藏时可回退或重开，不经过任何被锁住的分支', async ({ page }) => {
  await page.clock.install()
  const p = demo(),
    n = p.nodes[1]
  for (const o of n.ports)
    o.condition = { variable: p.variables[0].id, op: '≥', value: 60, unmet: 'hide' }
  n.timeout = { seconds: 2, portId: n.ports[0].id }
  await open(page, p)
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await page.clock.fastForward(3000)
  await expect(page.getByRole('alert')).toContainText('没有可选项')
  await expect(page.getByRole('timer')).toHaveCount(0)
  await button(page, '上一步').click()
  await expect(button(page, '开始试玩')).toBeVisible()
  await button(page, '关闭').click()
  await button(page, '手机预览').click()
  await expect(page.frameLocator('iframe').locator('canvas')).toHaveAttribute(
    'aria-label',
    /暂无可选项 · 重新开始/,
  )
})

test('没有变量时从选项直接创建变量并绑定', async ({ page }) => {
  await page.goto('/')
  await button(page, '新建项目').first().click()
  await page.getByLabel('项目名称').fill('测试属性')
  await button(page, '创建项目').click()
  await page.locator('.library-item').filter({ hasText: '选项分支' }).click()
  const second = page.locator('.port-config').nth(1)
  await second.getByText('添加条件').click()
  await page.getByLabel('变量名称').fill('声望')
  await page.getByLabel('初始值').fill('15')
  await button(page, '保存').click()
  await expect(second.getByLabel('项目变量')).toContainText('声望')
  await expect(second.getByLabel('触发数值')).toHaveValue('15')
  await expect(page.locator('.option-condition')).toHaveCount(1)
})

test('选项从单条件扩展为全部或任意，保留数值、删除引用保护和单条兼容', async ({ page }) => {
  const p = demo()
  p.variables[0].value = 60
  p.nodes[1].ports[0].condition = { variable: p.variables[0].id, op: '≥', value: 60, unmet: 'disable' }
  await open(page, p)
  const row = page.locator('.port-config').first()
  const gate = page.locator('.branch-gate')
  await page.locator('.card.choice').click()
  await row.getByText('添加条件').click()
  await expect(row.getByText('满足全部')).toHaveAttribute('aria-pressed', 'true')
  await expect(row.getByLabel('项目变量').last()).toContainText('悟性')
  await row.getByLabel('触发数值').last().fill('10')
  await expect(gate).toHaveAttribute('title', /灵力 ≥ 60 且 悟性 ≥ 10/)
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await expect(page.locator('.answer').first()).toBeDisabled()
  await expect(page.locator('.answer').first()).toContainText('悟性 ≥ 10（当前 8）')
  await button(page, '关闭').click()
  await page.locator('.card.choice').click()
  await row.getByText('满足任意').click()
  await row.getByText('隐藏').click()
  await page.reload()
  await expect(gate).toHaveAttribute('title', /灵力 ≥ 60 或 悟性 ≥ 10.*隐藏/)
  await page.locator('.var').filter({ hasText: '悟性' }).click()
  await page.getByTitle('删除变量').click()
  await expect(page.getByRole('alert')).toContainText('仍有节点使用')
  await button(page, '取消').click()
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await button(page, '进入剧情').click()
  await expect(page.locator('.type-label')).toContainText('流程分支')
  await button(page, '关闭').click()
  await page.locator('.card.choice').click()
  await row.getByLabel('移除条件 1').click()
  await expect(row.getByLabel('触发数值')).toHaveValue('10')
  await expect(row.getByText('满足任意')).toHaveCount(0)
  await expect(gate).toHaveAttribute('title', /悟性 ≥ 10.*隐藏/)
  await row.getByLabel('移除条件').click()
  await expect(gate).toHaveCount(0)
})

mcpTest('MCP 与 HTML 导出按组合条件筛选选项，限时默认项未解锁时切换路线', async ({ page, call }) => {
  const rules = [
    { variable: 'power', op: '≥', value: 60 },
    { variable: 'wisdom', op: '≥', value: 10 },
  ]
  const { projectId } = await call('create', {
    name: '试炼',
    variables: [
      { id: 'power', name: '灵力', value: 50 },
      { id: 'wisdom', name: '悟性', value: 10 },
    ],
    nodes: [
      { id: 's', kind: 'start', title: '开始', ports: [{ to: 'q' }] },
      {
        id: 'q',
        kind: 'choice',
        title: '山门',
        text: '选择路线',
        timeout: { seconds: 2, defaultOption: 1 },
        ports: [
          { to: 'a', label: '登顶', condition: { match: 'all', rules, unmet: 'hide' } },
          { to: 'a', label: '破阵', condition: { match: 'all', rules, unmet: 'disable' } },
          { to: 'b', label: '寻道', condition: { match: 'any', rules, unmet: 'hide' } },
        ],
      },
      { id: 'a', kind: 'end', title: '入山' },
      { id: 'b', kind: 'end', title: '云游' },
    ],
  })
  const waiting = await call('play', { projectId })
  expect(waiting.options).toEqual(['破阵', '寻道'])
  expect(waiting.disabledOptions[0].reason).toMatch(/灵力 ≥ 60.*且 悟性 ≥ 10/)
  expect(waiting.timeout.defaultOption).toBe(2)
  expect((await call('play', { projectId, choices: [0] })).trace.at(-1).id).toBe('b')
  const { path } = await call('export', { projectId, format: 'html' })
  await page.clock.install()
  await page.goto(pathToFileURL(path).href)
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute(
    'aria-label',
    /超时选择 寻道.*破阵（不可选）.*灵力 ≥ 60.*且 悟性 ≥ 10/,
  )
  await expect(canvas).not.toHaveAttribute('aria-label', /登顶/)
  await page.clock.fastForward(2100)
  await expect(canvas).toHaveAttribute('aria-label', /云游/)
})

test('条件节点可切换全部和任意，删除第一条保留第二条与原有出口', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.card.condition')
  await card.click()
  await button(page, '添加条件').click()
  await expect(button(page, '满足全部')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('触发数值').nth(1)).toHaveValue('8')
  await expect(card).toContainText('灵力 ≥ 60 且 悟性 ≥ 8')
  await expect(button(page, '置灰')).toHaveCount(0)
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await button(page, '判断条件').click()
  await expect(page.locator('.type-label')).toContainText('第二结局')
  await expect(page.locator('.timeline')).toContainText('· 不满足')
  await button(page, '结束测试').click()
  await card.click()
  await button(page, '满足任意').click()
  await page.reload()
  await expect(card).toContainText('灵力 ≥ 60 或 悟性 ≥ 8')
  await page.locator('.var').filter({ hasText: '悟性' }).click()
  await page.getByTitle('删除变量').click()
  await expect(page.getByRole('alert')).toContainText('仍有节点使用')
  await button(page, '取消').click()
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  await button(page, '判断条件').click()
  await expect(page.locator('.type-label')).toContainText('第一结局')
  await expect(page.locator('.timeline')).toContainText('· 满足')
  await button(page, '结束测试').click()
  await card.click()
  await button(page, '移除条件 1').click()
  await expect(button(page, '项目变量')).toContainText('悟性')
  await expect(page.getByLabel('触发数值')).toHaveValue('8')
  await expect(button(page, '满足任意')).toHaveCount(0)
  await expect(page.locator('.target-line button')).toHaveText(['第一结局', '第二结局'])
})

mcpTest('MCP 创建组合判断节点并导出 HTML，按满足与不满足自动分流', async ({ page, call }) => {
  for (const match of ['all', 'any']) {
    const { projectId } = await call('create', {
      name: '检票' + match,
      variables: [
        { id: 'cash', name: '余额', value: 100 },
        { id: 'time', name: '时间', value: 20 },
      ],
      nodes: [
        { kind: 'start', id: 's', title: '开始', ports: [{ to: 'c' }] },
        {
          kind: 'condition',
          id: 'c',
          title: '检票',
          condition: {
            match,
            rules: [
              { variable: 'cash', op: '≥', value: 101 },
              { variable: 'time', op: '≥', value: 20 },
            ],
          },
          ports: [{ to: 'y' }, { to: 'n' }],
        },
        { kind: 'end', id: 'y', title: '进站' },
        { kind: 'end', id: 'n', title: '改签' },
      ],
    })
    const expected = match === 'all' ? '改签' : '进站'
    const play = await call('play', { projectId })
    expect(play.trace.at(-1).title).toBe(expected)
    const { path } = await call('export', { projectId, format: 'html' })
    await page.goto(pathToFileURL(path).href)
    await expect(page.locator('canvas')).toHaveAttribute('aria-label', new RegExp(expected))
  }
})

test('空白项目新建判断时可创建变量，按初始值设置首条规则，支持同一属性上下限', async ({ page }) => {
  await page.goto('/')
  await button(page, '新建项目').first().click()
  await page.getByLabel('项目名称').fill('选车')
  await button(page, '创建项目').click()
  await page.locator('.library-item').filter({ hasText: '条件判断' }).click()
  await page.locator('.node-condition').getByText('添加变量').click()
  await page.getByLabel('变量名称').fill('预算')
  await page.getByLabel('初始值').fill('12.5')
  await button(page, '保存').click()
  await expect(page.getByLabel('触发数值')).toHaveValue('12.5')
  await button(page, '添加条件').click()
  const second = page.getByRole('group', { name: '条件 2' })
  await second.getByLabel('判断条件').click()
  await page.getByRole('option', { name: /^< 小于$/ }).click()
  await second.getByLabel('触发数值').fill('20')
  await page.reload()
  await expect(page.locator('.card.condition')).toContainText('预算 ≥ 12.5 且 预算 < 20')
})

mcpTest('选项效果在 MCP、超时回放和离线 Canvas 一致，后继判断读取全部更新', async ({ page, call }) => {
  const { projectId } = await call('create', {
    name: '兑换',
    objects: [
      { id: 'a', name: '买家', category: '用户' },
      { id: 'b', name: '卖家', category: '商户' },
    ],
    variables: [
      { id: 'cash', objectId: 'a', name: '余额', value: 10 },
      { id: 'paid', objectId: 'b', name: '余额', value: 0 },
    ],
    nodes: [
      { kind: 'start', id: 's', title: '开始', ports: [{ to: 'q' }] },
      {
        kind: 'choice',
        id: 'q',
        title: '付款',
        text: '确认支付？',
        timeout: { seconds: 2, defaultOption: 1 },
        ports: [
          {
            label: '确认',
            to: 'c',
            effects: [
              { variable: 'cash', op: '-=', value: 3 },
              { variable: 'paid', op: '+=', value: 3 },
            ],
          },
          { label: '取消', to: 'c' },
        ],
      },
      {
        kind: 'condition',
        id: 'c',
        title: '对账',
        condition: {
          match: 'all',
          rules: [
            { variable: 'cash', op: '=', value: 7 },
            { variable: 'paid', op: '=', value: 3 },
          ],
        },
        ports: [{ to: 'y' }, { to: 'n' }],
      },
      { kind: 'end', id: 'y', title: '已到账' },
      { kind: 'end', id: 'n', title: '未支付' },
    ],
  })
  for (const pick of [0, 1, 2]) {
    const play = await call('play', { projectId, choices: [pick] })
    expect(play.values).toEqual(pick === 2 ? { cash: 10, paid: 0 } : { cash: 7, paid: 3 })
    expect(play.trace.at(-1).id).toBe(pick === 2 ? 'n' : 'y')
  }
  const { path } = await call('export', { projectId, format: 'html' })
  await page.clock.install()
  await page.goto(pathToFileURL(path).href)
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('aria-label', /超时选择 确认/)
  await page.clock.fastForward(2100)
  await expect(canvas).toHaveAttribute('aria-label', /已到账/)
})

test('选项效果直接创建多个对象属性，排序、移除、撤销、刷新和回退重选', async ({ page }) => {
  await page.goto('/')
  const node = page.locator('.card.choice')
  await node.click()
  const port = page.locator('.port-config').first()
  const add = port.getByRole('button', { name: '添加效果' })
  const rows = port.locator('.effect-row')
  for (const [name, initial, amount] of [
    ['货船.燃料', '10', '2.5'],
    ['港口.库存', '5', '4'],
  ]) {
    await add.click()
    const row = rows.last()
    await row.getByLabel('项目变量').click()
    await page.getByRole('combobox', { name: '搜索或输入 对象.属性' }).fill(name)
    await page.getByLabel('初始值').fill(initial)
    await button(page, '创建并使用').click()
    await row.getByLabel('效果数值').fill(amount)
  }
  await rows.first().getByLabel('赋值方式').click()
  await page.getByRole('option', { name: /减少/ }).click()
  await rows.last().getByLabel('上移效果').click()
  await expect(rows.first().getByLabel('效果数值')).toHaveValue('4')
  await expect(node.locator('.branch-effects')).toHaveAttribute(
    'title',
    '港口 · 库存 += 4、货船 · 燃料 -= 2.5',
  )
  await rows.first().getByLabel('移除效果').click()
  await expect(rows).toHaveCount(1)
  await button(page, '撤销').click()
  await expect(node.locator('.branch-effects')).toHaveText('2')
  await page.reload()
  await node.click()
  await expect(rows.last().getByLabel('效果数值')).toHaveValue('2.5')
  await button(page, '运行测试').click()
  await button(page, '开始试玩').click()
  const fuel = page.locator('.value').filter({ hasText: '货船 · 燃料' }).locator('b')
  const stock = page.locator('.value').filter({ hasText: '港口 · 库存' }).locator('b')
  for (let i = 0; i < 2; i++) {
    await expect(fuel).toHaveText('10')
    await expect(stock).toHaveText('5')
    await button(page, '进入剧情').click()
    await expect(fuel).toHaveText('7.5')
    await expect(stock).toHaveText('9')
    await expect(page.locator('.timeline')).toContainText('货船 · 燃料 10 → 7.5')
    await button(page, '上一步').click()
  }
})
test('空白项目从选项直接新建首个属性，移除最后一条后恢复添加入口', async ({ page }) => {
  await page.goto('/')
  await button(page, '新建项目').first().click()
  await page.getByLabel('项目名称').fill('运输')
  await button(page, '创建项目').click()
  await page.locator('.library-item').filter({ hasText: '选项分支' }).click()
  const port = page.locator('.port-config').first()
  await port.getByText('添加效果').click()
  await port.getByLabel('变量名称').fill('港口.船只')
  await port.getByLabel('初始值').fill('2')
  await port.getByRole('button', { name: '保存' }).click()
  await expect(port.getByLabel('项目变量')).toContainText('港口 · 船只')
  await port.getByLabel('移除效果').click()
  await expect(page.locator('.branch-effects')).toHaveCount(0)
  await port.getByText('添加效果').click()
  await expect(port.getByLabel('项目变量')).toContainText('港口 · 船只')
})
