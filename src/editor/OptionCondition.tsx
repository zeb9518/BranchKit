import { EyeOff, ListFilter, LockKeyhole } from 'lucide-react'
import { defaultCondition, type ChoiceCondition } from '../domain/choices'
import type { Project } from '../domain/graph'
import type { Definition } from '../domain/objects'
import { AddAttribute } from './objects/QuickAttribute'
import { ConditionEditor } from './ConditionEditor'

export function OptionCondition({
  condition,
  p,
  change,
  event = false,
}: {
  event?: boolean
  condition?: ChoiceCondition
  p: Project
  change: (next?: ChoiceCondition, editingIndex?: number, addition?: Definition) => void
}) {
  if (!condition && !p.variables.length)
    return (
      <AddAttribute
        p={p}
        choice="添加条件"
        apply={(addition) => change(defaultCondition(addition.variable), undefined, addition)}
      />
    )
  if (!condition)
    return (
      <button className="add-condition" onClick={() => change(defaultCondition(p.variables[0]))}>
        <ListFilter size={14} />
        添加条件
      </button>
    )
  return (
    <div className="option-condition">
      <ConditionEditor
        condition={condition}
        p={p}
        change={(next, index, addition) => change({ ...next, unmet: condition.unmet }, index, addition)}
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
