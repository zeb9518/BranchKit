import { SetupEditor } from './SetupEditor'
import { Assignment, OptionEffects } from './OptionEffects'
import { applyDefinition, type Definition } from '../domain/objects'
import { AddAttribute } from './objects/QuickAttribute'
import { OptionCondition } from './OptionCondition'
import { ConditionEditor, VariableSelect } from './ConditionEditor'
import { defaultRule, nodeCondition, setNodeCondition } from '../domain/conditions'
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
import { playerFor } from '../player/extension'
import { NodeMedia } from '../assets/AssetLibrary'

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
  addSide,
  incoming,
}: {
  p: Project
  n: Block
  remove: () => void
  copy: () => void
  addSide: (port: string) => void
  incoming?: string[]
}) {
  const adapter = playerFor(p)
  const painted = adapter?.illustrated(p)
  const scenes = adapter?.sceneList(p) ?? {}
  const variables = p.variables
  const chances = n.kind === 'random' ? distribution(n.ports) : undefined
  const edit = useStudio((s) => s.edit)
  function patch(fn: (node: Block) => void, key?: string, addition?: Definition) {
    edit(
      (q) => {
        if (addition) applyDefinition(q, addition)
        fn(q.nodes.find((m) => m.id === n.id)!)
      },
      key && n.id + key,
    )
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
      {['choice', 'end', 'story'].includes(n.kind) && !(adapter && n.kind !== 'end') && !n.setup && (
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
      {adapter?.interactive(p) && n.kind === 'story' && (
        <SetupEditor
          p={p}
          setup={n.setup}
          change={(next, key, addition) =>
            patch(
              (m) => {
                if (next) {
                  m.setup = next
                  m.timing = { mode: 'manual' }
                } else delete m.setup
              },
              key && 'setup' + key,
              addition,
            )
          }
        />
      )}
      {n.setup && (
        <label>
          说明
          <textarea
            rows={3}
            value={n.text}
            onChange={(e) => patch((m) => (m.text = e.target.value), 'text')}
          />
        </label>
      )}
      {adapter && !n.setup && ['choice', 'story'].includes(n.kind) && (
        <>
          <adapter.Field
            n={n}
            value={n.text}
            label="对白 · 每行一句"
            update={(v) => patch((m) => (m.text = v), 'text')}
            scene={(v) =>
              patch((m) => {
                m.visual = v
                if (m.media) delete m.media.background
              })
            }
          />
          <small>
            {painted
              ? '点人物可查看该角色的第一句建议。完整对白保留在本场回顾。'
              : '换行翻页。用「我：」「旁白：」或角色名切换说话人。'}
          </small>
          <label>
            {painted ? '人物上方的旁白' : '当前任务'}
            <input
              value={n.objective ?? ''}
              maxLength={80}
              onChange={(e) => patch((m) => (m.objective = e.target.value), 'objective')}
            />
          </label>
          <label>
            默认说话人
            <input
              list="project-speakers"
              value={n.speaker ?? ''}
              maxLength={40}
              onChange={(e) => patch((m) => (m.speaker = e.target.value), 'speaker')}
            />
          </label>
          <datalist id="project-speakers">
            {[...new Set(['旁白', '我', ...adapter.castList(p, n).map((r) => r.name)])].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </datalist>
          <label>
            场景
            <Select
              label="场景"
              value={adapter.sceneId(n, scenes)}
              options={Object.entries(scenes).map(([value, label]) => ({ value, label }))}
              change={(v) =>
                patch((m) => {
                  m.visual = v
                  if (m.media) delete m.media.background
                })
              }
            />
          </label>
        </>
      )}
      {['story', 'choice', 'end'].includes(n.kind) && (
        <NodeMedia
          p={p}
          n={n}
          change={(v) =>
            patch((m) => {
              m.media = v
            })
          }
        />
      )}
      {n.kind === 'choice' && <ChoiceTimeout node={n} patch={patch} />}
      {n.kind === 'loop' && (
        <>
          <label>
            最多循环次数
            <input
              type="number"
              min={1}
              max={1000}
              value={n.value || ''}
              onChange={(e) => patch((m) => (m.value = Math.trunc(Number(e.target.value))), 'limit')}
            />
          </label>
          <small>每次进入消耗一次。把事件末尾接回此节点，次数用尽后走第二个出口。</small>
        </>
      )}
      {n.kind === 'event' && (
        <div className="message">
          符合条件的事件按相对权重抽取。冷却按再次进入本节点的次数计算。全部不可用时走最后的兜底出口。
        </div>
      )}
      {!n.setup && n.kind === 'story' && <StoryTiming node={n} patch={patch} archiveAuto={painted} />}
      {n.kind === 'condition' && (
        <div className="node-condition">
          {variables.length ? (
            <ConditionEditor
              p={p}
              condition={nodeCondition(n)}
              change={(next, index, addition) =>
                patch(
                  (m) => setNodeCondition(m, next),
                  index === undefined ? undefined : 'condition' + index,
                  addition,
                )
              }
            />
          ) : (
            <AddAttribute
              p={p}
              apply={(addition) =>
                patch((m) => setNodeCondition(m, defaultRule(addition.variable)), undefined, addition)
              }
            />
          )}
        </div>
      )}
      {n.kind === 'effect' && (
        <>
          {variables.length ? (
            <label>
              项目变量
              <VariableSelect
                p={p}
                value={n.variable}
                change={(value, addition) => patch((m) => (m.variable = value), undefined, addition)}
              />
            </label>
          ) : (
            <AddAttribute
              p={p}
              apply={(addition) =>
                patch(
                  (m) => {
                    m.variable = addition.variable.id
                  },
                  undefined,
                  addition,
                )
              }
            />
          )}
          <label>
            赋值方式
            <div className="row">
              <Assignment
                key={n.id}
                op={n.op}
                value={n.value}
                change={(fields) =>
                  patch(
                    (m) => Object.assign(m, fields),
                    fields.value !== undefined ? 'value' : undefined,
                  )
                }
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
                    disabled={n.ports.length <= 2 || (n.kind === 'event' && i === n.ports.length - 1)}
                    onClick={() => patch((m) => removePort(m, i))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                (n.kind === 'condition' || n.kind === 'loop') && <b>{o.label}</b>
              )}
              <TargetPicker
                nodes={p.nodes}
                source={n.id}
                port={o}
                change={(id) => patch((m) => (m.ports[i].to = id))}
              />
              {n.kind === 'event' &&
                (i === n.ports.length - 1 ? (
                  <small>兜底出口</small>
                ) : (
                  <div className="row">
                    <label>
                      权重
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        max="1000000"
                        value={o.weight ?? 1}
                        onChange={(e) =>
                          patch(
                            (m) =>
                              (m.ports[i].weight = Math.max(
                                0.01,
                                Math.min(1000000, Number(e.target.value)),
                              )),
                            'weight' + i,
                          )
                        }
                      />
                    </label>
                    <label>
                      冷却次数
                      <input
                        type="number"
                        min="0"
                        max="1000"
                        value={o.cooldown ?? 0}
                        onChange={(e) =>
                          patch(
                            (m) =>
                              (m.ports[i].cooldown = Math.min(
                                1000,
                                Math.max(0, Math.trunc(Number(e.target.value))),
                              )),
                            'cool' + i,
                          )
                        }
                      />
                    </label>
                  </div>
                ))}
              {adapter && n.kind === 'choice' && (
                <details className="brief">
                  <summary>选择后的对白</summary>
                  {painted && (
                    <small>填写「角色名：一句回应」。按路线显示第一句，其余内容可在回顾查看。</small>
                  )}
                  <adapter.Field
                    n={n}
                    label="回应"
                    value={o.reply ?? ''}
                    placeholder="留空沿用事件结果"
                    update={(v) => patch((m) => (m.ports[i].reply = v), 'reply' + i)}
                  />
                  {o.action !== undefined && (
                    <adapter.Field
                      n={n}
                      label="失手时"
                      value={o.failure ?? ''}
                      placeholder="留空沿用失败结果"
                      update={(v) => patch((m) => (m.ports[i].failure = v), 'failure' + i)}
                    />
                  )}
                </details>
              )}
              {(n.kind === 'choice' || (n.kind === 'event' && i !== n.ports.length - 1)) && (
                <div className="option-actions">
                  <OptionCondition
                    event={n.kind === 'event'}
                    condition={o.condition}
                    p={p}
                    change={(next, editingIndex, addition) =>
                      patch(
                        (m) => {
                          if (next) m.ports[i].condition = next
                          else delete m.ports[i].condition
                        },
                        editingIndex !== undefined ? o.id + 'condition' + editingIndex : undefined,
                        addition,
                      )
                    }
                  />
                  {n.kind === 'choice' && (
                    <OptionEffects
                      p={p}
                      effects={o.effects}
                      change={(next, editingIndex, addition) =>
                        patch(
                          (m) => {
                            if (next.length) m.ports[i].effects = next
                            else delete m.ports[i].effects
                          },
                          editingIndex !== undefined ? o.id + 'effect' + editingIndex : undefined,
                          addition,
                        )
                      }
                    />
                  )}
                  {n.kind === 'choice' && o.to && (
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
                  m.ports.splice(m.ports.length - (m.kind === 'event' ? 1 : 0), 0, {
                    id: uid(),
                    label: (m.kind === 'random' ? '分支 ' : '选项 ') + (m.ports.length + 1),
                  }),
                )
              }
            >
              <Plus size={15} />
              {n.kind === 'event' ? '新增事件' : '新增选项'}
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
      {!p.player && ['story', 'choice', 'end'].includes(n.kind) && (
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
