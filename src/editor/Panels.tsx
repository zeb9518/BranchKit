import { OptionCondition } from './OptionCondition'
import { ConditionEditor, VariableSelect } from './ConditionEditor'
import { nodeCondition, setNodeCondition } from '../domain/conditions'
import { branchLabel, distribution, removePort } from '../domain/branches'
import { ChoiceTimeout, ProbabilitySummary, ProbabilityField } from './BranchSettings'
import { Select } from '../shared/Select'
import { StoryTiming } from './StoryTiming'
import {
  GitBranchPlus,
  GitMerge,
  ChevronRight,
  X,
  Plus,
  Play,
  Trash2,
  Copy,
  CircleAlert,
  CircleCheck,
  Flag,
} from 'lucide-react'
import { TargetPicker } from './TargetPicker'
import { Badge } from '../shared/NodeBadge'
import { block, uid, isMulti, labels, validate, type Project, type Block } from '../domain/graph'
import { useStudio } from '../workspace/store'

export function Panel({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  return (
    <aside className="panel">
      <div className="panel-head">
        <h3>{title}</h3>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </aside>
  )
}

export function Inspector({
  p,
  n,
  remove,
  copy,
  variable,
  addSide,
  incoming,
}: {
  p: Project
  n: Block
  remove: () => void
  copy: () => void
  variable: (portId?: string) => void
  addSide: (port: string) => void
  incoming?: string[]
}) {
  const chances = n.kind === 'random' ? distribution(n.ports) : undefined
  const edit = useStudio((s) => s.edit)
  function patch(fn: (node: Block) => void, key?: string) {
    edit((q) => fn(q.nodes.find((m) => m.id === n.id)!), key && n.id + key)
  }
  return (
    <>
      <div className="type-label">
        <Badge kind={n.timeout ? 'timedChoice' : n.kind} />
        {n.timeout ? '限时选择' : labels[n.kind]}
      </div>
      {incoming && incoming.length > 1 && (
        <details className="join-details">
          <summary>
            <GitMerge size={14} />
            汇合 · {incoming.length} 条路径
          </summary>
          {incoming.map((from, i) => (
            <div key={i}>{from}</div>
          ))}
        </details>
      )}
      <label>
        节点名称
        <input
          value={n.title}
          maxLength={48}
          onChange={(e) => patch((m) => (m.title = e.target.value), 'title')}
        />
      </label>
      {['choice', 'end', 'story'].includes(n.kind) && (
        <label>
          {n.kind === 'choice' ? '问题' : '内容'}
          <textarea
            value={n.text}
            rows={4}
            onChange={(e) => patch((m) => (m.text = e.target.value), 'text')}
            placeholder="输入给玩家看的文字"
          />
        </label>
      )}
      {n.kind === 'choice' && <ChoiceTimeout node={n} patch={patch} />}
      {n.kind === 'story' && <StoryTiming node={n} patch={patch} />}
      {n.kind === 'condition' && (
        <div className="node-condition">
          {p.variables.length ? (
            <ConditionEditor
              variables={p.variables}
              condition={nodeCondition(n)}
              change={(next, index) =>
                patch(
                  (m) => setNodeCondition(m, next),
                  index === undefined ? undefined : 'condition' + index,
                )
              }
            />
          ) : (
            <button className="secondary wide" onClick={() => variable()}>
              <Plus size={15} />
              添加变量
            </button>
          )}
        </div>
      )}
      {n.kind === 'effect' && (
        <>
          <label>
            项目变量
            <VariableSelect
              variables={p.variables}
              value={n.variable}
              change={(value) => patch((m) => (m.variable = value))}
            />
          </label>
          {!p.variables.length && (
            <button className="secondary wide" onClick={() => variable()}>
              <Plus size={15} />
              添加变量
            </button>
          )}
          <label>
            赋值方式
            <div className="row">
              <Select
                label="赋值方式"
                value={n.op}
                options={[
                  ['+=', '增加'],
                  ['-=', '减少'],
                  ['=', '设为'],
                ].map(([op, hint]) => ({ value: op, label: op, hint }))}
                change={(op) => patch((m) => (m.op = op))}
              />
              <input
                type="number"
                key={n.id}
                defaultValue={n.value}
                onChange={(e) => patch((m) => (m.value = Number(e.target.value) || 0), 'value')}
                onBlur={(e) => (e.target.value = String(n.value))}
              />
            </div>
          </label>
        </>
      )}
      {n.ports.length > 0 && (
        <div className="port-list">
          <div className="section-title">
            {isMulti(n.kind) ? '分支选项' : '连接到'}
            {chances && <small>分支概率</small>}
          </div>
          {n.kind === 'choice' && n.ports.every((o) => o.condition) && (
            <div className="condition-warning">
              每个选项都有限制，建议保留一个无条件选项，避免玩家无路可走。
            </div>
          )}
          {chances && (
            <ProbabilitySummary
              chances={chances}
              reset={() => patch((m) => m.ports.forEach((o) => delete o.probability))}
            />
          )}
          {n.ports.map((o, i) => (
            <div className="port-config" key={o.id}>
              {isMulti(n.kind) ? (
                <div className="row">
                  <b>{branchLabel(i)}</b>
                  <input
                    aria-label={'选项 ' + (i + 1)}
                    value={o.label}
                    onChange={(e) => patch((m) => (m.ports[i].label = e.target.value), o.id)}
                  />
                  {chances && (
                    <ProbabilityField
                      index={i}
                      node={n}
                      percent={chances.percentages[i]}
                      patch={patch}
                    />
                  )}
                  <button
                    title="删除选项"
                    className="icon"
                    disabled={n.ports.length <= 2}
                    onClick={() => patch((m) => removePort(m, i))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                n.kind === 'condition' && <b>{o.label}</b>
              )}
              <TargetPicker
                nodes={p.nodes}
                source={n.id}
                port={o}
                change={(id) => patch((m) => (m.ports[i].to = id))}
              />
              {n.kind === 'choice' && (
                <div className="option-actions">
                  <OptionCondition
                    condition={o.condition}
                    variables={p.variables}
                    createVariable={() => variable(o.id)}
                    change={(next, editingIndex) =>
                      patch(
                        (m) => {
                          if (next) m.ports[i].condition = next
                          else delete m.ports[i].condition
                        },
                        editingIndex !== undefined ? o.id + 'condition' + editingIndex : undefined,
                      )
                    }
                  />
                  {o.to && (
                    <button
                      className="create-side"
                      disabled={n.ports.length >= 256 || p.nodes.length >= 2000}
                      onClick={() => addSide(o.id)}
                      title={
                        '保留原选项，新支线结束后回到「' +
                        p.nodes.find((q) => q.id === o.to)?.title +
                        '」'
                      }
                    >
                      <GitBranchPlus size={14} />
                      添加支线
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {isMulti(n.kind) && (
            <button
              className="secondary wide"
              disabled={n.ports.length >= 256}
              onClick={() =>
                patch((m) =>
                  m.ports.push({
                    id: uid(),
                    label: (m.kind === 'random' ? '分支 ' : '选项 ') + (m.ports.length + 1),
                  }),
                )
              }
            >
              <Plus size={15} />
              新增选项
            </button>
          )}
        </div>
      )}
      {n.kind !== 'start' && n.kind !== 'end' && (
        <div className="risk-config">
          <div className="section-title">
            <Flag size={14} />
            提前结局
            {n.risk && (
              <button title="取消提前结局" className="icon" onClick={() => patch((m) => delete m.risk)}>
                <X size={14} />
              </button>
            )}
          </div>
          <Select
            label="提前结局"
            value={n.risk?.to ?? ''}
            options={[
              { value: '', label: '无提前结局' },
              { value: ':new', label: '新建结局节点', icon: <Plus /> },
              ...p.nodes
                .filter((m) => m.kind === 'end')
                .map((m) => ({
                  value: m.id,
                  label: m.title,
                  icon: <Badge kind="end" />,
                  hint: m.stage,
                })),
            ]}
            search={p.nodes.filter((m) => m.kind === 'end').length > 5 ? '搜索结局' : undefined}
            change={(id) => {
              edit((q) => {
                const item = q.nodes.find((m) => m.id === n.id)!
                if (!id) {
                  delete item.risk
                  return
                }
                let to = id
                if (id === ':new') {
                  const end = block('end', n.position.x + 340, n.position.y + 160)
                  while (
                    q.nodes.some(
                      (m) =>
                        Math.abs(m.position.x - end.position.x) < 270 &&
                        Math.abs(m.position.y - end.position.y) < 230,
                    )
                  )
                    end.position.y += 180
                  end.title = '意外结局'
                  end.text = '你的故事在这里提前落幕。'
                  end.stage = n.stage
                  q.nodes.push(end)
                  to = end.id
                }
                item.risk = { chance: item.risk?.chance ?? 10, to }
              })
            }}
          />
          {n.risk && (
            <>
              <label>
                触发概率（%）
                <input
                  aria-label="触发概率"
                  type="number"
                  min="0.01"
                  max="100"
                  step="any"
                  defaultValue={n.risk.chance}
                  key={n.risk.to}
                  onChange={(e) => {
                    const v = e.target.valueAsNumber
                    if (v > 0 && v <= 100) patch((m) => (m.risk!.chance = v), 'risk')
                  }}
                  onBlur={(e) => (e.target.value = String(n.risk!.chance))}
                />
              </label>
              <small>每次离开此节点时判定一次，未触发则走原出口。</small>
            </>
          )}
        </div>
      )}
      {['story', 'choice', 'end'].includes(n.kind) && (
        <details className="brief">
          <summary>对白与素材说明</summary>
          <label>
            说话人
            <input
              placeholder="留空使用节点名称"
              maxLength={40}
              value={n.speaker ?? ''}
              onChange={(e) => patch((m) => (m.speaker = e.target.value), 'speaker')}
            />
          </label>
          <label>
            场景描述
            <input
              placeholder="地点、光线、氛围等，供生成素材使用"
              value={n.visual ?? ''}
              onChange={(e) => patch((m) => (m.visual = e.target.value), 'visual')}
            />
          </label>
        </details>
      )}
      {n.kind !== 'start' && (
        <div className="row actions">
          <button className="secondary" onClick={copy}>
            <Copy size={15} />
            复制
          </button>
          <button className="secondary danger" onClick={remove}>
            <Trash2 size={15} />
            删除节点
          </button>
        </div>
      )}
    </>
  )
}
export function Checks({ p, focus, run }: { p: Project; focus: (id: string) => void; run: () => void }) {
  const issues = validate(p)
  return issues.length ? (
    <>
      <div className="message bad">
        <CircleAlert size={18} />
        发现 {issues.length} 个问题
      </div>
      {issues.map((issue, i) => (
        <button key={i} className="issue" onClick={() => focus(issue.id)}>
          <div>
            <strong>{p.nodes.find((n) => n.id === issue.id)?.title || '流程'}</strong>
            <p>{issue.message}</p>
          </div>
          <ChevronRight size={16} />
        </button>
      ))}
    </>
  ) : (
    <>
      <div className="message ok">
        <CircleCheck size={18} />
        校验通过
      </div>
      <p>
        共 {p.nodes.length} 个节点，
        {p.nodes.filter((n) => n.kind === 'end').length} 个结局。所有节点均可到达，出口已连接。
      </p>
      <button className="primary wide" onClick={run}>
        <Play size={15} />
        运行测试
      </button>
    </>
  )
}
