import { Timer, RotateCcw } from 'lucide-react'
import type { Block } from '../domain/graph'
import {
  branchLabel,
  defaultTimeout,
  distribution,
  formatPercent,
  timeoutPort,
} from '../domain/branches'
import { presetLabels } from '../shared/NodeBadge'
import { Select } from '../shared/Select'
import './branches.css'

type Patch = (fn: (node: Block) => void, key?: string) => void

export function ChoiceTimeout({ node, patch }: { node: Block; patch: Patch }) {
  const limit = node.timeout
  return (
    <div className="choice-timeout">
      <button
        className="timeout-switch"
        role="switch"
        aria-checked={!!limit}
        onClick={() =>
          patch((n) => {
            if (n.timeout) {
              delete n.timeout
              if (n.title === presetLabels.timedChoice) n.title = presetLabels.choice
            } else {
              n.timeout = defaultTimeout(n)
              if (n.title === presetLabels.choice) n.title = presetLabels.timedChoice
            }
          })
        }
      >
        <Timer size={16} />
        限时选择
        <i />
      </button>
      {limit && (
        <div className="timeout-fields">
          <label>
            时限（秒）
            <input
              type="number"
              title="可设置 1 至 300 秒的整数"
              min="1"
              max="300"
              step="1"
              defaultValue={limit.seconds}
              onChange={(e) => {
                const value = e.target.valueAsNumber
                if (value >= 1 && value <= 300 && Number.isInteger(value))
                  patch((n) => (n.timeout!.seconds = value), 'limit')
              }}
              onBlur={(e) => (e.target.value = String(limit.seconds))}
            />
          </label>
          <div>
            超时默认选项
            <Select
              label="超时默认选项"
              value={limit.portId}
              change={(id) => patch((n) => (n.timeout!.portId = id))}
              search={node.ports.length > 6 ? '搜索选项' : undefined}
              options={node.ports.map((o, i) => ({
                value: o.id,
                label: branchLabel(i) + ' · ' + (o.label || '未命名选项'),
              }))}
            />
          </div>
        </div>
      )}
      {timeoutPort(node)?.condition && (
        <small className="timeout-fallback">默认选项未解锁时，自动选择第一个可用选项。</small>
      )}
    </div>
  )
}

export function ProbabilitySummary({
  chances,
  reset,
}: {
  chances: ReturnType<typeof distribution>
  reset: () => void
}) {
  const { automatic, percentages, error, fixed } = chances
  return (
    <div className="prob-summary">
      <div className="prob-bar" aria-hidden="true">
        {percentages.map((p, i) => (
          <i key={i} style={{ width: p + '%' }} />
        ))}
      </div>
      <div className="prob-info">
        <span>
          {error
            ? '已填写 ' + formatPercent(fixed)
            : automatic === percentages.length
              ? '等概率分配'
              : automatic
                ? '已填 ' + formatPercent(fixed) + ' · ' + automatic + ' 项自动分配'
                : '合计 100%'}
        </span>
        <button onClick={reset} disabled={automatic === percentages.length}>
          <RotateCcw size={13} />
          恢复均分
        </button>
      </div>
      {error ? <div role="alert">{error}</div> : <div>留空的分支平分剩余概率，填 0 可停用。</div>}
    </div>
  )
}

export function ProbabilityField({
  node,
  index,
  percent,
  patch,
}: {
  node: Block
  index: number
  percent: number
  patch: Patch
}) {
  const port = node.ports[index]
  return (
    <div className="prob-field">
      <input
        type="number"
        min="0"
        max="100"
        step="0.01"
        aria-label={'分支 ' + (index + 1) + ' 概率'}
        value={port.probability ?? ''}
        placeholder={String(Number(percent.toFixed(2)))}
        title={
          port.probability === undefined ? '自动分配 · ' + formatPercent(percent) : '清空后自动分配'
        }
        onChange={(e) => {
          const value = e.target.valueAsNumber
          patch((n) => {
            if (Number.isNaN(value)) delete n.ports[index].probability
            else n.ports[index].probability = Math.min(100, Math.max(0, Number(value.toFixed(2))))
          }, port.id + 'prob')
        }}
      />
      <span>%</span>
    </div>
  )
}
