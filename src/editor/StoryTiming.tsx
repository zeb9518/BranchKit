import type { Block } from '../domain/graph'
import { autoSeconds, duration, storyMode } from '../player/playback'
import { Select } from '../shared/Select'
export function StoryTiming({
  archiveAuto = false,
  node,
  patch,
}: {
  node: Block
  archiveAuto?: boolean
  patch: (fn: (n: Block) => void, key?: string) => void
}) {
  const mode = storyMode(node)
  return (
    <>
      <label>
        剧情推进
        <Select
          label="剧情推进"
          value={mode}
          options={[
            {
              value: 'auto',
              label: archiveAuto ? '直接记入回顾' : '按字数自动推进',
              hint: archiveAuto
                ? '保留剧情，直接进入下一次选择'
                : '约 ' + autoSeconds(node.text) + ' 秒',
            },
            { value: 'timed', label: '指定时长' },
            { value: 'manual', label: '手动继续' },
            { value: 'skip', label: '自动跳过' },
          ]}
          change={(value) =>
            patch((n) => {
              if (value === 'timed')
                n.timing = {
                  mode: 'timed',
                  seconds: Math.min(300, autoSeconds(n.text)),
                }
              else if (value === 'skip' || value === 'manual') n.timing = { mode: value }
              else delete n.timing
            })
          }
        />
      </label>
      {mode === 'timed' && (
        <label>
          停留时间（秒）
          <input
            type="number"
            min="0.5"
            max="300"
            step="0.5"
            defaultValue={duration(node)}
            onChange={(e) => {
              const seconds = e.target.valueAsNumber
              if (seconds >= 0.5 && seconds <= 300)
                patch((n) => (n.timing = { mode: 'timed', seconds }), 'duration')
            }}
            onBlur={(e) => (e.target.value = String(duration(node)))}
          />
        </label>
      )}
      {mode === 'skip' && <small>隐藏本段对白，仍会执行提前结局判定。</small>}
    </>
  )
}
