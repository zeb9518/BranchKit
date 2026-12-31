import { Plus, X } from 'lucide-react'
import { setupNames, type Setup } from '../domain/setup'
import type { Project } from '../domain/graph'
import type { Definition } from '../domain/objects'
import { Select } from '../shared/Select'
import { OptionEffects } from './OptionEffects'

export function SetupEditor({
  p,
  setup,
  change,
}: {
  p: Project
  setup?: Setup
  change: (next?: Setup, key?: string, addition?: Definition) => void
}) {
  const empty = () => ({ label: '', effects: [] })
  function update(
    i: number,
    next: Partial<Setup['items'][number]>,
    key?: string,
    addition?: Definition,
  ) {
    if (setup)
      change(
        { ...setup, items: setup.items.map((item, j) => (i === j ? { ...item, ...next } : item)) },
        key,
        addition,
      )
  }
  function amount(name: string, key: 'count' | 'pool') {
    if (!setup) return
    return (
      <label>
        {name}
        <input
          type="number"
          min={1}
          max={100}
          value={setup[key] ?? setup.items.length}
          onChange={(e) =>
            change(
              { ...setup, [key]: Math.min(100, Math.max(1, Math.floor(Number(e.target.value)))) },
              key,
            )
          }
        />
      </label>
    )
  }
  return (
    <>
      <label>
        剧情互动
        <Select
          label="剧情互动"
          value={setup?.mode ?? 'plain'}
          options={[
            { value: 'plain', label: '普通对白' },
            ...Object.entries(setupNames).map(([value, label]) => ({ value, label })),
          ]}
          change={(mode) =>
            change(
              mode === 'plain'
                ? undefined
                : {
                    mode: mode as Setup['mode'],
                    count: mode === 'draw' ? 1 : (setup?.count ?? 1),
                    items: setup?.items ?? [empty(), empty()],
                  },
            )
          }
        />
      </label>
      {setup && (
        <div className="setup-editor">
          {setup.mode === 'draft' && (
            <div className="row">
              {amount('随机展示', 'pool')}
              {amount('选择数量', 'count')}
            </div>
          )}
          {setup.mode === 'points' && amount('可分配点数', 'count')}
          <p className="prob-summary">
            {setup.mode === 'points'
              ? '每投入一点，执行一次该项效果。'
              : setup.mode === 'draw'
                ? '每次从下列项目中等概率抽取一项。'
                : '从候选池随机展示，选定后按列表顺序执行效果。'}
          </p>
          {setup.items.map((item, i) => (
            <div className="port-config" key={i}>
              <div className="row">
                <input
                  aria-label={'候选项 ' + (i + 1)}
                  placeholder="候选项名称"
                  value={item.label}
                  onChange={(e) => update(i, { label: e.target.value }, 'name' + i)}
                />
                <button
                  className="icon"
                  aria-label="删除候选项"
                  disabled={setup.items.length <= 1}
                  onClick={() => change({ ...setup, items: setup.items.filter((_, j) => j !== i) })}
                >
                  <X size={14} />
                </button>
              </div>
              <div className="option-actions">
                <OptionEffects
                  p={p}
                  effects={item.effects}
                  change={(effects, index, addition) =>
                    update(
                      i,
                      { effects },
                      index === undefined ? undefined : i + 'value' + index,
                      addition,
                    )
                  }
                />
              </div>
            </div>
          ))}
          <button
            className="secondary wide"
            disabled={setup.items.length >= 100}
            onClick={() => change({ ...setup, items: [...setup.items, empty()] })}
          >
            <Plus size={14} />
            添加候选项
          </button>
        </div>
      )}
    </>
  )
}
