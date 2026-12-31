import { applyEffects, type Effect } from './effects.ts'
import type { Step, Variable } from './graph.ts'

export const setupNames = { draw: '随机抽取', draft: '选择词条', points: '分配点数' } as const
export type Setup = {
  mode: keyof typeof setupNames
  count: number
  pool?: number
  items: { label: string; effects: Effect[] }[]
}

export function setupProblem(setup: Setup, variables: Set<string>) {
  const { mode, items, count, pool } = setup
  if (!items.length || items.some((i) => !i.label.trim())) return '请填写所有候选项名称'
  if (items.some((i) => i.effects.some((e) => !variables.has(e.variable))))
    return '候选项引用了不存在的属性'
  if (mode === 'draw' && count !== 1) return '每次随机抽取一项'
  if (mode === 'draft' && (count > (pool ?? items.length) || (pool ?? 0) > items.length))
    return '请检查可选数量和候选池大小'
  if (mode === 'points' && items.some((i) => !i.effects.length)) return '每个加点项至少需要一条效果'
}

function sample(total: number, size: number, draw: () => number) {
  const indices = Array.from({ length: total }, (_, i) => i)
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(draw() * (indices.length - i))
    ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
  return indices.slice(0, size)
}

export function offer(setup: Setup, draw: () => number) {
  const total = setup.items.length
  if (setup.mode === 'points') return setup.items.map((_, i) => i)
  return sample(total, setup.mode === 'draw' ? 1 : (setup.pool ?? total), draw)
}

// Suggest a complete, editable selection without consuming the story's random stream.
export function randomPicks(setup: Setup, offered: number[], draw = Math.random) {
  if (setup.mode === 'points')
    return Array.from({ length: setup.count }, () => Math.floor(draw() * offered.length))
  return sample(offered.length, setup.count, draw)
}

// Choice numbers refer to the displayed order, never to hidden pool entries.
export function commitSetup(
  setup: Setup,
  offered: number[],
  picks: number[],
  step: Step,
  variables: Variable[],
) {
  if (
    picks.length !== setup.count ||
    picks.some((i) => !Number.isInteger(i) || i < 0 || i >= offered.length) ||
    (setup.mode !== 'points' && new Set(picks).size !== picks.length)
  )
    throw Error('请按要求完成选择')
  const values = { ...step.values }
  const labels: string[] = []
  const changes: string[] = []
  for (const [i, index] of offered.entries()) {
    const item = setup.items[index]
    const times = picks.filter((k) => k === i).length
    if (!times) continue
    labels.push(item.label + (times > 1 ? ' ×' + times : ''))
    for (let j = 0; j < times; j++) changes.push(...applyEffects(values, variables, item.effects))
  }
  return { values, summary: labels.join('、'), changes }
}
