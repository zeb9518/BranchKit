import type { Block, Step, Variable } from './graph.ts'

export const operators = ['≥', '>', '=', '≤', '<', '≠'] as const
export type ConditionRule = {
  variable: string
  op: (typeof operators)[number]
  value: number
}
export type ConditionGroup = { match: 'all' | 'any'; rules: ConditionRule[] }
export type Condition = ConditionRule | ConditionGroup

// Single-rule nodes store the comparison directly on the v1 block.
export function nodeCondition(node: Block): Condition {
  return (
    node.condition ?? { variable: node.variable, op: node.op as ConditionRule['op'], value: node.value }
  )
}

export function setNodeCondition(node: Block, condition: Condition) {
  const first = 'rules' in condition ? condition.rules[0] : condition
  node.variable = first.variable
  node.op = first.op
  node.value = first.value
  if ('rules' in condition && condition.rules.length > 1) node.condition = condition
  else delete node.condition
}

function readVariables(node: Block) {
  const keys = (condition: Condition) => conditionRules(condition).map((rule) => rule.variable)
  if (node.kind === 'condition') return keys(nodeCondition(node))
  return node.ports.flatMap((port) => (port.condition ? keys(port.condition) : []))
}

function writtenVariables(node: Block) {
  if (node.kind === 'effect') return [node.variable]
  if (node.setup) return node.setup.items.flatMap((item) => item.effects.map((e) => e.variable))
  return node.ports.flatMap((port) => port.effects?.map((effect) => effect.variable) ?? [])
}

export function referencedVariables(node: Block) {
  return [...readVariables(node), ...writtenVariables(node)]
}

export function referenceLabel(node: Block, id: string) {
  if (!writtenVariables(node).includes(id)) return '读取'
  return readVariables(node).includes(id) ? '读写' : '写入'
}

export function usesVariable(node: Block, id: string) {
  return referencedVariables(node).includes(id)
}

// Keep existing single rules readable in local projects and v1 files.
export function conditionRules(condition: Condition): ConditionRule[] {
  if ('rules' in condition) return condition.rules
  const { variable, op, value } = condition
  return [{ variable, op, value }]
}

export function meetsCondition(condition: Condition, values: Step['values']) {
  const matches = (rule: ConditionRule) => compare(values[rule.variable], rule.op, rule.value)
  if (!('rules' in condition)) return matches(condition)
  return condition.match === 'any' ? condition.rules.some(matches) : condition.rules.every(matches)
}

export function compare(current: number, op: string, target: number) {
  if (!Number.isFinite(current) || !Number.isFinite(target)) return false
  switch (op) {
    case '≥':
      return current >= target
    case '>':
      return current > target
    case '=':
      return current === target
    case '≤':
      return current <= target
    case '<':
      return current < target
    case '≠':
      return current !== target
    default:
      return false
  }
}

export function conditionLabel(condition: Condition, variables: Variable[], values?: Step['values']) {
  const joiner = 'rules' in condition && condition.match === 'any' ? ' 或 ' : ' 且 '
  return conditionRules(condition)
    .map((rule) => {
      const name = variables.find((v) => v.id === rule.variable)?.name ?? '未选择变量'
      const current = values ? '（当前 ' + (values[rule.variable] ?? '未知') + '）' : ''
      return [name, rule.op, rule.value].join(' ') + current
    })
    .join(joiner)
}

export function defaultRule(variable: Variable): ConditionRule {
  return { variable: variable.id, op: '≥', value: variable.value }
}
