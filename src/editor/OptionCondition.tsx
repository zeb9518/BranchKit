import { EyeOff, ListFilter, LockKeyhole } from 'lucide-react'
import { defaultCondition, type ChoiceCondition } from '../domain/choices'
import type { Variable } from '../domain/graph'
import { ConditionEditor } from './ConditionEditor'

export function OptionCondition({
  condition,
  variables,
  createVariable,
  change,
  event = false,
}: {
  event?: boolean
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
  return (
    <div className="option-condition">
      <ConditionEditor
        condition={condition}
        variables={variables}
        change={(next, index) => change({ ...next, unmet: condition.unmet }, index)}
        remove={() => change()}
      />
      {!event && (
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
      )}
    </div>
  )
}
