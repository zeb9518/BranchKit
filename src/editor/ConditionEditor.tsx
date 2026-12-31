import { ListFilter, Plus, X } from 'lucide-react'
import {
  conditionRules,
  defaultRule,
  operators,
  type Condition,
  type ConditionRule,
} from '../domain/conditions'
import type { Project } from '../domain/graph'
import { attributePath, qualifiedVariables, type Definition } from '../domain/objects'
import { QuickAttribute } from './objects/QuickAttribute'
import { Select } from '../shared/Select'

const operationNames = {
  '≥': '大于等于',
  '>': '大于',
  '=': '等于',
  '≤': '小于等于',
  '<': '小于',
  '≠': '不等于',
}
const comparisons = operators.map((op) => ({ value: op, label: op, hint: operationNames[op] }))

export function VariableSelect({
  p,
  value,
  change,
}: {
  p: Project
  value: string
  change: (id: string, addition?: Definition) => void
}) {
  const variables = qualifiedVariables(p)
  return (
    <Select
      label="项目变量"
      placeholder="选择变量"
      value={value}
      search="搜索或输入 对象.属性"
      normalizeSearch={attributePath}
      footer={(query, close) => (
        <QuickAttribute
          p={p}
          query={query}
          cancel={close}
          apply={(addition) => {
            change(addition.variable.id, addition)
            close()
          }}
        />
      )}
      options={variables.map((v) => ({
        value: v.id,
        label: v.name,
        hint: '初始值 ' + v.value,
      }))}
      change={change}
    />
  )
}

export function ConditionEditor({
  condition,
  p,
  change,
  remove,
}: {
  condition: Condition
  p: Project
  change: (next: Condition, editingIndex?: number, addition?: Definition) => void
  remove?: () => void
}) {
  const variables = p.variables
  const rules = conditionRules(condition)
  const match = 'rules' in condition ? condition.match : 'all'
  const nextVariable = variables.find((v) => !rules.some((r) => r.variable === v.id)) ?? variables[0]

  function update(next: ConditionRule[], editingIndex?: number, addition?: Definition) {
    if (!next.length) return remove?.()
    change(next.length === 1 ? next[0] : { rules: next, match }, editingIndex, addition)
  }
  function editRule(index: number, patch: Partial<ConditionRule>, addition?: Definition) {
    update(
      rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)),
      patch.value !== undefined ? index : undefined,
      addition,
    )
  }
  return (
    <div className="condition-editor">
      <div className="condition-heading condition-mode">
        <span>
          <ListFilter size={14} />
          {remove ? '触发条件' : '判断条件'}
        </span>
        {rules.length > 1 && (
          <div role="group" aria-label="条件组合">
            <button aria-pressed={match === 'all'} onClick={() => change({ match: 'all', rules })}>
              满足全部
            </button>
            <button aria-pressed={match === 'any'} onClick={() => change({ match: 'any', rules })}>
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
            p={p}
            value={rule.variable}
            change={(variable, addition) => editRule(i, { variable }, addition)}
          />
          <Select
            label={remove ? '比较方式' : '判断条件'}
            value={rule.op}
            options={comparisons}
            change={(op) => editRule(i, { op: op as ConditionRule['op'] })}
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
          {(rules.length > 1 || remove) && (
            <button
              className="icon"
              aria-label={rules.length === 1 ? '移除条件' : '移除条件 ' + (i + 1)}
              title="移除条件"
              onClick={() => update(rules.filter((_, index) => index !== i))}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      <button
        className="add-condition"
        disabled={!nextVariable || rules.some((rule) => !rule.variable)}
        title={rules.some((rule) => !rule.variable) ? '请先选择项目变量' : undefined}
        onClick={() => update([...rules, defaultRule(nextVariable)])}
      >
        <Plus size={14} />
        添加条件
      </button>
    </div>
  )
}
