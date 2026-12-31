import { useState } from 'react'
import { ChevronDown, ChevronUp, Plus, X, Zap } from 'lucide-react'
import { effectOps, type Effect } from '../domain/effects'
import type { Project } from '../domain/graph'
import type { Definition } from '../domain/objects'
import { Select } from '../shared/Select'
import { VariableSelect } from './ConditionEditor'
import { AddAttribute } from './objects/QuickAttribute'

const hints = { '+=': '增加', '-=': '减少', '=': '设为' }
const operations = effectOps.map((op) => ({ value: op, label: op, hint: hints[op] }))

export function Assignment({
  op,
  value,
  change,
}: {
  op: string
  value: number
  change: (patch: Partial<Pick<Effect, 'op' | 'value'>>) => void
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <>
      <Select
        label="赋值方式"
        value={op}
        options={operations}
        change={(op) => change({ op: op as Effect['op'] })}
      />
      <input
        aria-label="效果数值"
        type="number"
        step="any"
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value)
          const value = e.target.valueAsNumber
          if (Number.isFinite(value)) change({ value })
        }}
        onBlur={() => setDraft(undefined)}
      />
    </>
  )
}

export function OptionEffects({
  p,
  effects = [],
  change,
}: {
  p: Project
  effects?: Effect[]
  change: (next: Effect[], editingIndex?: number, addition?: Definition) => void
}) {
  function add(variable: string, addition?: Definition) {
    change([...effects, { variable, op: '+=', value: 1 }], undefined, addition)
  }
  function update(index: number, patch: Partial<Effect>, addition?: Definition) {
    change(
      effects.map((e, i) => (i === index ? { ...e, ...patch } : e)),
      patch.value !== undefined ? index : undefined,
      addition,
    )
  }
  function move(index: number, step: number) {
    const next = [...effects]
    next.splice(index + step, 0, ...next.splice(index, 1))
    change(next)
  }
  if (!p.variables.length)
    return <AddAttribute p={p} choice="添加效果" apply={(a) => add(a.variable.id, a)} />
  const next = p.variables.find((v) => !effects.some((e) => e.variable === v.id)) ?? p.variables[0]
  const append = (
    <button className="add-condition" onClick={() => add(next.id)}>
      {effects.length ? <Plus size={14} /> : <Zap size={14} />}添加效果
    </button>
  )
  if (!effects.length) return append
  return (
    <div className="option-effects">
      <div className="condition-heading">
        <span>
          <Zap size={14} />
          执行效果
        </span>
        <small>按顺序执行</small>
        {append}
      </div>
      {effects.map((effect, i) => (
        <div className="effect-row" key={i} role="group" aria-label={'效果 ' + (i + 1)}>
          <VariableSelect
            p={p}
            value={effect.variable}
            change={(variable, addition) => update(i, { variable }, addition)}
          />
          <Assignment op={effect.op} value={effect.value} change={(patch) => update(i, patch)} />
          {effects.length > 1 && (
            <div className="effect-order">
              <button
                title="上移效果"
                aria-label="上移效果"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ChevronUp size={14} />
              </button>
              <button
                title="下移效果"
                aria-label="下移效果"
                disabled={i === effects.length - 1}
                onClick={() => move(i, 1)}
              >
                <ChevronDown size={14} />
              </button>
            </div>
          )}
          <button
            className="icon"
            title="移除效果"
            aria-label="移除效果"
            onClick={() => change(effects.filter((_, j) => j !== i))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
