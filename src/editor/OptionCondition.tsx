import { EyeOff, ListFilter, LockKeyhole, X } from 'lucide-react'
import { defaultCondition, operators, type ChoiceCondition } from '../domain/choices'
import type { Variable } from '../domain/graph'
import { Select } from '../shared/Select'

const operationNames = {
  '≥': '大于等于',
  '>': '大于',
  '=': '等于',
  '≤': '小于等于',
  '<': '小于',
  '≠': '不等于',
}
export const comparisons = operators.map((op) => ({ value: op, label: op, hint: operationNames[op] }))

export function VariableSelect({
  variables,
  value,
  change,
}: {
  variables: Variable[]
  value: string
  change: (id: string) => void
}) {
  return (
    <Select
      label="项目变量"
      placeholder="选择变量"
      value={value}
      search={variables.length > 6 ? '搜索变量' : undefined}
      options={variables.map((v) => ({
        value: v.id,
        label: v.name,
        hint: '初始值 ' + v.value,
      }))}
      change={change}
    />
  )
}

export function OptionCondition({
  condition,
  variables,
  createVariable,
  change,
}: {
  condition?: ChoiceCondition
  variables: Variable[]
  createVariable: () => void
  change: (next?: ChoiceCondition, editingValue?: boolean) => void
}) {
  if (!condition)
    return (
      <button
        className="add-condition"
        onClick={() => (variables.length ? change(defaultCondition(variables[0])) : createVariable())}
      >
        <ListFilter size={14} />
        添加条件
      </button>
    )
  return (
    <div className="option-condition">
      <div className="condition-heading">
        <ListFilter size={14} />
        触发条件
        <button className="icon" aria-label="移除条件" title="移除条件" onClick={() => change()}>
          <X size={14} />
        </button>
      </div>
      <div className="condition-inputs">
        <VariableSelect
          variables={variables}
          value={condition.variable}
          change={(variable) => change({ ...condition, variable })}
        />
        <Select
          label="比较方式"
          value={condition.op}
          options={comparisons}
          change={(op) => change({ ...condition, op: op as ChoiceCondition['op'] })}
        />
        <input
          type="number"
          step="any"
          aria-label="触发数值"
          defaultValue={condition.value}
          onChange={(e) => {
            const value = e.target.valueAsNumber
            if (Number.isFinite(value)) change({ ...condition, value }, true)
          }}
          onBlur={(e) => (e.target.value = String(condition.value))}
        />
      </div>
      <div className="condition-mode">
        不满足时
        <div role="group" aria-label="不满足时">
          <button
            aria-pressed={condition.unmet === 'disable'}
            onClick={() => change({ ...condition, unmet: 'disable' })}
          >
            <LockKeyhole size={12} />
            置灰
          </button>
          <button
            aria-pressed={condition.unmet === 'hide'}
            onClick={() => change({ ...condition, unmet: 'hide' })}
          >
            <EyeOff size={13} />
            隐藏
          </button>
        </div>
      </div>
    </div>
  )
}
