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
import { Badge } from './Cards'
import {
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
            <select value={n.variable} onChange={(e) => patch((m) => (m.variable = e.target.value))}>
              <option value="">选择变量</option>
              {p.variables.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · 初始值 {v.value}
                </option>
              ))}
            </select>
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
              <select value={n.op} onChange={(e) => patch((m) => (m.op = e.target.value))}>
                {(n.kind === 'condition' ? ['≥', '>', '=', '≤', '<', '≠'] : ['+=', '-=', '=']).map(
                  (op) => (
                    <option key={op}>{op}</option>
                  ),
                )}
              </select>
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
            {n.kind === 'random' && <small>每个分支等概率</small>}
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
              <select
                aria-label={'连接到 ' + o.label}
                value={o.to ?? ''}
                onChange={(e) => patch((m) => (m.ports[i].to = e.target.value || undefined))}
              >
                <option value="">未连接</option>
                {p.nodes
                  .filter((m) => m.kind !== 'start' && m.id !== n.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title || labels[m.kind]}
                    </option>
                  ))}
              </select>
            </div>
          ))}
          {isMulti(n.kind) && (
            <button
              className="secondary wide"
              onClick={() =>
                patch((m) => m.ports.push({ id: uid(), label: '选项 ' + (m.ports.length + 1) }))
              }
            >
              <Plus size={15} />
              新增选项
            </button>
          )}
        </div>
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
