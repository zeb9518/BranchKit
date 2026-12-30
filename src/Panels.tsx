import { Select } from './Select'
import { useState } from 'react'
import {
  Check,
  ChevronRight,
  X,
  Plus,
  Play,
  Trash2,
  Copy,
  RotateCcw,
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Flag,
  Settings2,
  Waypoints,
} from 'lucide-react'
import { TargetPicker } from './TargetPicker'
import { Badge } from './Cards'
import {
  block,
  uid,
  isLogic,
  isMulti,
  labels,
  initial,
  advance,
  validate,
  type Project,
  type Block,
} from './graph'
import { useStudio } from './store'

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
}: {
  p: Project
  n: Block
  remove: () => void
  copy: () => void
  variable: () => void
}) {
  const edit = useStudio((s) => s.edit)
  function patch(fn: (node: Block) => void, key?: string) {
    edit((q) => fn(q.nodes.find((m) => m.id === n.id)!), key && n.id + key)
  }
  return (
    <>
      <div className="type-label">
        <Badge kind={n.kind} />
        {labels[n.kind]}
      </div>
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
      {isLogic(n.kind) && (
        <>
          <label>
            项目变量
            <Select
              label="项目变量"
              placeholder="选择变量"
              value={n.variable}
              search={p.variables.length > 6 ? '搜索变量' : undefined}
              options={p.variables.map((v) => ({
                value: v.id,
                label: v.name,
                hint: '初始值 ' + v.value,
              }))}
              change={(value) => patch((m) => (m.variable = value))}
            />
          </label>
          {!p.variables.length && (
            <button className="secondary wide" onClick={variable}>
              <Plus size={15} />
              添加变量
            </button>
          )}
          <label>
            {n.kind === 'condition' ? '判断条件' : '赋值方式'}
            <div className="row">
              <Select
                label={n.kind === 'condition' ? '判断条件' : '赋值方式'}
                value={n.op}
                options={(n.kind === 'condition'
                  ? [
                      ['≥', '大于等于'],
                      ['>', '大于'],
                      ['=', '等于'],
                      ['≤', '小于等于'],
                      ['<', '小于'],
                      ['≠', '不等于'],
                    ]
                  : [
                      ['+=', '增加'],
                      ['-=', '减少'],
                      ['=', '设为'],
                    ]
                ).map(([op, hint]) => ({ value: op, label: op, hint }))}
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
            {n.kind === 'random' && <small>每支 {Number((100 / n.ports.length).toFixed(1))}%</small>}
          </div>
          {n.ports.map((o, i) => (
            <div className="port-config" key={o.id}>
              {isMulti(n.kind) ? (
                <div className="row">
                  <b>{String.fromCharCode(65 + i)}</b>
                  <input
                    aria-label={'选项 ' + (i + 1)}
                    value={o.label}
                    onChange={(e) => patch((m) => (m.ports[i].label = e.target.value), o.id)}
                  />
                  <button
                    title="删除选项"
                    className="icon"
                    disabled={n.ports.length <= 2}
                    onClick={() => patch((m) => m.ports.splice(i, 1))}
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
            </div>
          ))}
          {isMulti(n.kind) && (
            <button
              className="secondary wide"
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
        共 {p.nodes.length} 个节点，{p.nodes.filter((n) => n.kind === 'end').length}{' '}
        个结局。所有节点均可到达，出口已连接。
      </p>
      <button className="primary wide" onClick={run}>
        <Play size={15} />
        运行测试
      </button>
    </>
  )
}
export function Player({ p, onStep }: { p: Project; onStep: (id: string) => void }) {
  const [steps, setSteps] = useState(() => [initial(p)])
  const [error, setError] = useState('')
  const s = steps.at(-1)!,
    n = p.nodes.find((a) => a.id === s.id)!
  function jump(next: typeof steps) {
    setError('')
    setSteps(next)
    onStep(next.at(-1)!.id)
  }
  function next(id?: string) {
    try {
      jump([...steps, advance(p, s, id)])
    } catch (err) {
      setError(String(err))
    }
  }
  return (
    <>
      <div className="type-label">
        <Badge kind={n.kind} />
        {n.title}
        <small>第 {steps.length} 步</small>
      </div>
      {(n.stage || n.speaker) && <p>{[n.stage, n.speaker].filter(Boolean).join(' · ')}</p>}
      <p className="narration">
        {n.kind === 'start'
          ? p.name
          : n.kind === 'effect' || n.kind === 'condition'
            ? p.variables.find((v) => v.id === n.variable)?.name + ' ' + n.op + ' ' + n.value
            : n.kind === 'random'
              ? '随机选择一个分支'
              : n.text}
      </p>
      {error && <p role="alert">{error}</p>}
      {n.kind === 'choice' ? (
        n.ports.map((o) => (
          <button key={o.id} className="answer" onClick={() => next(o.id)}>
            {o.label}
            <ChevronRight size={16} />
          </button>
        ))
      ) : n.kind === 'end' ? (
        <div className="message ok">
          <Flag size={17} />
          已到达结局
        </div>
      ) : (
        <button className="primary wide" onClick={() => next()}>
          {n.kind === 'start' ? '开始试玩' : '继续'}
          <ChevronRight size={15} />
        </button>
      )}
      <div className="row actions">
        <button
          className="secondary"
          disabled={steps.length === 1}
          onClick={() => jump(steps.slice(0, -1))}
        >
          <ArrowLeft size={15} />
          上一步
        </button>
        <button className="secondary" onClick={() => jump([initial(p)])}>
          <RotateCcw size={15} />
          重新开始
        </button>
      </div>
      {!!p.variables.length && (
        <>
          <h4>
            <Settings2 size={15} />
            当前变量
          </h4>
          {p.variables.map((v) => (
            <div className="value" key={v.id}>
              {v.name}
              <b>{s.values[v.id]}</b>
            </div>
          ))}
        </>
      )}
      <h4>
        <Waypoints size={15} />
        执行路径
      </h4>
      <div className="timeline">
        {steps.map((s, i) => (
          <div key={i}>
            <Check size={14} />
            <div>
              {p.nodes.find((n) => n.id === s.id)?.title}
              <small>{steps[i + 1]?.note}</small>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
