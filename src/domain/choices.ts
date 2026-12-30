import type { Block, Port, Step, Variable } from './graph.ts'
import { conditionLabel, defaultRule, meetsCondition, type Condition } from './conditions.ts'

export type ChoiceCondition = Condition & { unmet: 'disable' | 'hide' }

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
