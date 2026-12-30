import type { Block, Port, Step, Variable } from './graph.ts'

export const operators = ['≥', '>', '=', '≤', '<', '≠'] as const
export type ChoiceCondition = {
  variable: string
  op: (typeof operators)[number]
  value: number
  unmet: 'disable' | 'hide'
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

export function conditionLabel(condition: ChoiceCondition, variables: Variable[]) {
  const variable = variables.find((v) => v.id === condition.variable)
  return [variable?.name ?? '未知变量', condition.op, condition.value].join(' ')
}

export function defaultCondition(variable: Variable): ChoiceCondition {
  return { variable: variable.id, op: '≥', value: variable.value, unmet: 'disable' }
}

// The editor, Canvas and MCP share the same visible order and effective timeout target.
export function choiceState(node: Block, values: Step['values'], variables: Variable[]) {
  const options: { port: Port; reason?: string }[] = []
  let first: Port | undefined
  let timeout: Port | undefined
  for (const port of node.ports) {
    const c = port.condition
    if (c && !compare(values[c.variable], c.op, c.value)) {
      if (c.unmet === 'disable') {
        const reason =
          '需要' + conditionLabel(c, variables) + '（当前 ' + (values[c.variable] ?? '未知') + '）'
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
