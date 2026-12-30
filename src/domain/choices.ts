import type { Block, Port, Step, Variable } from './graph.ts'

export const operators = ['≥', '>', '=', '≤', '<', '≠'] as const
export type ChoiceRule = {
  variable: string
  op: (typeof operators)[number]
  value: number
}
export type ChoiceCondition = (ChoiceRule | { match: 'all' | 'any'; rules: ChoiceRule[] }) & {
  unmet: 'disable' | 'hide'
}

// Keep existing single rules readable in local projects and v1 files.
export function conditionRules(condition: ChoiceCondition): ChoiceRule[] {
  if ('rules' in condition) return condition.rules
  const { variable, op, value } = condition
  return [{ variable, op, value }]
}

export function meetsCondition(condition: ChoiceCondition, values: Step['values']) {
  const matches = (rule: ChoiceRule) => compare(values[rule.variable], rule.op, rule.value)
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

export function conditionLabel(
  condition: ChoiceCondition,
  variables: Variable[],
  values?: Step['values'],
) {
  const joiner = 'rules' in condition && condition.match === 'any' ? ' 或 ' : ' 且 '
  return conditionRules(condition)
    .map((rule) => {
      const name = variables.find((v) => v.id === rule.variable)?.name ?? '未知变量'
      const current = values ? '（当前 ' + (values[rule.variable] ?? '未知') + '）' : ''
      return [name, rule.op, rule.value].join(' ') + current
    })
    .join(joiner)
}

export function defaultRule(variable: Variable): ChoiceRule {
  return { variable: variable.id, op: '≥', value: variable.value }
}

export function defaultCondition(variable: Variable) {
  return { ...defaultRule(variable), unmet: 'disable' } as const
}

// The editor, Canvas and MCP share the same visible order and effective timeout target.
export function choiceState(node: Block, values: Step['values'], variables: Variable[]) {
  const options: { port: Port; reason?: string }[] = []
  let first: Port | undefined
  let timeout: Port | undefined
  for (const port of node.ports) {
    const c = port.condition
    if (c && !meetsCondition(c, values)) {
      if (c.unmet === 'disable') {
        const reason = '需要' + conditionLabel(c, variables, values)
        options.push({ port, reason })
      }
      continue
    }
    options.push({ port })
    first ??= port
    if (port.id === node.timeout?.portId) timeout = port
  }
  if (node.timeout) timeout ??= first
  return { options, timeout, blocked: !first }
}
