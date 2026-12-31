import { setupNames } from '../domain/setup.ts'
import { effectsLabel } from '../domain/effects.ts'
import { qualifiedVariables } from '../domain/objects.ts'
import { conditionLabel, nodeCondition } from '../domain/conditions.ts'
import { distribution, formatPercent, timeoutPort } from '../domain/branches.ts'
import { timingLabel } from '../player/playback.ts'
import { labels, type Project } from '../domain/graph.ts'

export function assets(p: Project) {
  const entries: {
    kind: 'background' | 'portrait'
    path: string
    nodes: string[]
    prompt: string
  }[] = []
  const cast = new Map<string, string[]>()
  for (const n of p.nodes) {
    if (!['story', 'choice', 'end'].includes(n.kind)) continue
    const context = [p.name, p.genre, n.stage, n.title].filter(Boolean).join(' · ')
    entries.push({
      kind: 'background',
      path: 'assets/bg-' + n.id + '.webp',
      nodes: [n.id],
      prompt:
        context +
        '。' +
        (n.visual?.trim() || n.text) +
        '。竖屏 9:16 场景，中央留出对白区域，无文字和界面。',
    })
    const speaker = n.speaker?.trim()
    if (speaker) cast.set(speaker, [...(cast.get(speaker) ?? []), n.id])
  }
  for (const [speaker, nodes] of cast)
    entries.push({
      kind: 'portrait',
      nodes,
      path: 'assets/portrait-' + nodes[0] + '.webp',
      prompt:
        p.name +
        ' · ' +
        p.genre +
        '，' +
        speaker +
        '。正方形角色头像，面部居中，造型与其他场景保持一致，无文字。',
    })
  return entries
}

export function script(p: Project) {
  const variables = qualifiedVariables(p)
  const names = new Map(p.nodes.map((n) => [n.id, n.title + ' (' + n.id + ')']))
  const lines = [
    '# ' + p.name,
    p.genre,
    '## 初始变量',
    ...variables.map((v) => '- ' + v.name + ' = ' + v.value),
    '## 事件与分支',
  ]
  for (const n of p.nodes) {
    lines.push('### ' + [n.stage, labels[n.kind], names.get(n.id)].filter(Boolean).join(' · '))
    if (n.objective) lines.push('当前任务 · ' + n.objective)
    if (n.kind === 'loop') lines.push('最多进入循环体 ' + n.value + ' 次，之后走第二个出口。')
    if (n.text) lines.push((n.speaker ? n.speaker + '：' : '') + n.text)
    if (n.setup) {
      lines.push(
        setupNames[n.setup.mode] +
          ' · ' +
          n.setup.count +
          (n.setup.pool ? '（随机展示 ' + n.setup.pool + ' 项）' : ''),
      )
      for (const item of n.setup.items)
        lines.push('- ' + item.label + ' · ' + effectsLabel(item.effects, variables))
    } else if (n.kind === 'story') lines.push('推进 · ' + timingLabel(n))
    if (n.timeout)
      lines.push(
        '限时选择 · ' +
          n.timeout.seconds +
          ' 秒，超时默认选择「' +
          timeoutPort(n)?.label +
          '」' +
          (timeoutPort(n)?.condition ? '，不可用时改选首个可用项' : ''),
      )
    if (n.visual) lines.push('场景说明 · ' + n.visual)
    if (n.kind === 'condition') lines.push('判断 · ' + conditionLabel(nodeCondition(n), variables))
    if (n.kind === 'effect')
      lines.push(
        '变量 · ' + variables.find((v) => v.id === n.variable)?.name + ' ' + n.op + ' ' + n.value,
      )
    if (n.risk)
      lines.push('- 提前结局 ' + n.risk.chance + '% → ' + names.get(n.risk.to) + '，否则按以下出口继续')
    const chances = n.kind === 'random' ? distribution(n.ports).percentages : undefined
    for (const [i, o] of n.ports.entries())
      lines.push(
        '- ' +
          o.label +
          (o.condition
            ? '（需要' +
              conditionLabel(o.condition, variables) +
              '，不满足时' +
              (o.condition.unmet === 'hide' ? '隐藏' : '置灰') +
              '）'
            : '') +
          (o.effects?.length ? '（效果 ' + effectsLabel(o.effects, variables) + '）' : '') +
          (n.kind === 'event'
            ? i === n.ports.length - 1
              ? '（兜底）'
              : '（权重 ' + (o.weight ?? 1) + '，冷却 ' + (o.cooldown ?? 0) + ' 次）'
            : '') +
          (chances ? ' (' + formatPercent(chances[i]) + ')' : '') +
          ' → ' +
          names.get(o.to!) +
          (o.reply ? '\n  回应 · ' + o.reply : '') +
          (o.failure ? '\n  失手 · ' + o.failure : ''),
      )
  }
  return lines.join('\n\n') + '\n'
}
export const guide = `# 从剧本制作抖音互动作品

1. 打开 preview.html 测试对话。script.md 列出分区、事件、变量和出口。story.json 包含结构化剧本，保留节点 ID，按连线推进。
2. 请素材生成 Agent 按 assets.json 的 prompt 逐项生成有使用权的原创素材。相同说话人共用头像。按 path 放入 source 目录，保留 assets 子目录。缺图可用纯文字预览。
3. 在 BranchKit 仓库运行 pnpm doubridge <解压后的目录>。脚本在新目录调用官方 CLI 的 template 准备 SDK，接入已有素材，执行 check 和 pack。需要已安装并登录的 douyin-interact-bridge-cli。
4. 用抖音互动创作 Skill 对照剧本和分支调整生成工程，在真机检查安全区、交互、素材与结局。改动后重新执行官方 check 和 pack。未经授权不上传或投稿。

创作指引 https://creator.douyin.com/doubridge/portal/guide
`
