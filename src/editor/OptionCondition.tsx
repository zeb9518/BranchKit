import { EyeOff, ListFilter, LockKeyhole, Plus, X } from 'lucide-react'
import {
  conditionRules,
  defaultCondition,
  defaultRule,
  operators,
  type ChoiceCondition,
  type ChoiceRule,
} from '../domain/choices'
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
  change: (next?: ChoiceCondition, editingIndex?: number) => void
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
  const rules = conditionRules(condition)
  const match = 'rules' in condition ? condition.match : 'all'
  const { unmet } = condition
  const nextVariable = variables.find((v) => !rules.some((r) => r.variable === v.id)) ?? variables[0]

  function update(next: ChoiceRule[], editingIndex?: number) {
    if (!next.length) return change()
    change(next.length === 1 ? { ...next[0], unmet } : { rules: next, match, unmet }, editingIndex)
  }
  function editRule(index: number, patch: Partial<ChoiceRule>) {
    update(
      rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)),
      patch.value !== undefined ? index : undefined,
    )
  }
  return (
    <div className="option-condition">
      <div className="condition-heading condition-mode">
        <span>
          <ListFilter size={14} />
          触发条件
        </span>
        {rules.length > 1 && (
          <div role="group" aria-label="条件组合">
            <button
              aria-pressed={match === 'all'}
              onClick={() => change({ match: 'all', rules, unmet })}
            >
              满足全部
            </button>
            <button
              aria-pressed={match === 'any'}
              onClick={() => change({ match: 'any', rules, unmet })}
            >
              满足任意
            </button>
          </div>
        )}
      </div>
      {rules.map((rule, i) => (
        <div
          key={rules.length + ':' + i}
          className="condition-inputs"
          role="group"
          aria-label={'条件 ' + (i + 1)}
        >
          <VariableSelect
            variables={variables}
            value={rule.variable}
            change={(variable) => editRule(i, { variable })}
          />
          <Select
            label="比较方式"
            value={rule.op}
            options={comparisons}
            change={(op) => editRule(i, { op: op as ChoiceRule['op'] })}
          />
          <input
            type="number"
            step="any"
            aria-label="触发数值"
            defaultValue={rule.value}
            onChange={(e) => {
              const value = e.target.valueAsNumber
              if (Number.isFinite(value)) editRule(i, { value })
            }}
            onBlur={(e) => (e.target.value = String(rule.value))}
          />
          <button
            className="icon"
            aria-label={rules.length === 1 ? '移除条件' : '移除条件 ' + (i + 1)}
            title="移除条件"
            onClick={() => update(rules.filter((_, index) => index !== i))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button
        className="add-condition"
        disabled={!nextVariable}
        onClick={() => update([...rules, defaultRule(nextVariable)])}
      >
        <Plus size={14} />
        添加条件
      </button>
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
