import type { Step, Variable } from './graph.ts'

export const effectOps = ['+=', '-=', '='] as const
export type Effect = { variable: string; op: (typeof effectOps)[number]; value: number }

export function effectsLabel(effects: Effect[], variables: Variable[]) {
  return effects
    .map(({ variable, op, value }) =>
      [variables.find((v) => v.id === variable)?.name ?? '未知属性', op, value].join(' '),
    )
    .join('、')
}

// Work on the new step only. Later assignments see the results of earlier ones.
export function applyEffects(
  values: Step['values'],
  variables: Variable[],
  effects: { variable: string; op: string; value: number }[],
) {
  return effects.map(({ variable, op, value }) => {
    const target = variables.find((v) => v.id === variable)
    if (!target || !Object.hasOwn(values, variable)) throw Error('请选择有效的赋值属性')
    if (!effectOps.some((item) => item === op)) throw Error('赋值运算符无效')
    const before = values[variable]
    const after = op === '+=' ? before + value : op === '-=' ? before - value : value
    if (!Number.isFinite(after)) throw Error('数值超出范围')
    values[variable] = after
    return target.name + ' ' + before + ' → ' + after
  })
}
