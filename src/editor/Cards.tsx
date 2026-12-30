import { conditionLabel, nodeCondition } from '../domain/conditions'
import { branchLabel, distribution, formatPercent } from '../domain/branches'
import { Badge } from '../shared/NodeBadge'
import { useEffect } from 'react'
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
  type Node,
  BaseEdge,
  getBezierPath,
  type EdgeProps,
  EdgeLabelRenderer,
} from '@xyflow/react'
import { EyeOff, LockKeyhole, Flag, Braces, GitMerge, Ellipsis, Plus, Layers } from 'lucide-react'
import { type Variable, type Block, isMulti, labels, width } from '../domain/graph'

export type CardNode = Node<
  {
    block: Block
    variables: Variable[]
    incoming?: string[]
    problem: boolean
    marked: boolean
    quick?: (port: string, point: { x: number; y: number }) => void
    running: boolean
    more: () => void
  },
  'card'
>
export function Card({ id, data, selected }: NodeProps<CardNode>) {
  const { block: n, problem, running } = data
  const variable = data.variables.find((v) => v.id === n.variable)?.name
  const formula = n.kind === 'condition' ? conditionLabel(nodeCondition(n), data.variables) : ''
  const chances = n.kind === 'random' ? distribution(n.ports) : undefined
  const update = useUpdateNodeInternals()
  useEffect(() => {
    update(id)
  }, [id, n.ports.length, n.risk?.to, n.text, update])
  function quick(e: React.MouseEvent<HTMLDivElement>, port: string) {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    data.quick?.(port, { x: r.right, y: r.top + r.height / 2 })
  }
  function outlet(i: number) {
    const port = n.ports[i]
    return (
      <Handle
        position={Position.Right}
        type="source"
        id={port.id}
        className={port.to ? 'linked' : 'free'}
        onClick={(e) => quick(e, port.id)}
        title={port.label + ' · 点击添加，或拖到空白处新建节点'}
      />
    )
  }
  return (
    <div
      className={[
        'card',
        n.kind,
        selected || data.marked ? 'selected' : '',
        problem ? 'problem' : '',
        running ? 'running' : '',
      ].join(' ')}
      style={{ width: width(n.kind) }}
    >
      {n.kind !== 'start' && <Handle type="target" position={Position.Left} title="输入" />}
      <div className="card-head">
        <Badge kind={n.timeout ? 'timedChoice' : n.kind} />
        <strong>{n.title || labels[n.kind]}</strong>
        {data.incoming && data.incoming.length > 1 && (
          <span className="join-badge" title={'汇合 · ' + data.incoming.join(' / ')}>
            <GitMerge size={13} />
            {data.incoming.length}
          </span>
        )}
        <button
          title="配置节点"
          className="more nodrag"
          onClick={(e) => {
            e.stopPropagation()
            data.more()
          }}
        >
          <Ellipsis size={17} />
        </button>
      </div>
      {['story', 'choice', 'end'].includes(n.kind) && (
        <div className={'card-text ' + (!n.text ? 'muted' : '')}>{n.text || '点击填写内容'}</div>
      )}
      {isMulti(n.kind) && (
        <div className="outputs">
          {n.ports.map((o, i) => (
            <div className="branch" key={o.id}>
              <b>{n.kind === 'choice' ? branchLabel(i) : '⚄'}</b>
              <span>{o.label}</span>
              {o.condition && (
                <small
                  className="branch-gate"
                  title={
                    conditionLabel(o.condition, data.variables) +
                    (o.condition.unmet === 'hide' ? ' · 不满足时隐藏' : ' · 不满足时置灰')
                  }
                >
                  {o.condition.unmet === 'hide' ? <EyeOff size={12} /> : <LockKeyhole size={11} />}
                  {n.timeout?.portId !== o.id && (
                    <span>
                      {'rules' in o.condition && o.condition.rules.length > 1
                        ? (o.condition.match === 'all' ? '全部' : '任意') +
                          ' · ' +
                          o.condition.rules.length +
                          ' 项'
                        : conditionLabel(o.condition, data.variables)}
                    </span>
                  )}
                </small>
              )}
              {chances && <small className="branch-info">{formatPercent(chances.percentages[i])}</small>}
              {n.timeout?.portId === o.id && (
                <small className="branch-info">{n.timeout.seconds}s 默认</small>
              )}
              {outlet(i)}
            </div>
          ))}
        </div>
      )}
      {n.kind === 'condition' && (
        <div className="outputs conditions">
          <div className="branch" title={formula}>
            <b>{n.condition ? (n.condition.match === 'all' ? '全部' : '任意') : 'IF'}</b>
            <span>{formula}</span>
            {outlet(0)}
          </div>
          <div className="branch">
            <b>ELSE</b>
            <span>否则</span>
            {outlet(1)}
          </div>
        </div>
      )}
      {n.kind === 'effect' && (
        <div className="formula">
          <span>
            <Braces size={14} />
            {variable || '未选择变量'}
          </span>
          <b>
            {n.op === '=' ? '=' : n.op[0]} {n.value}
          </b>
        </div>
      )}
      {n.risk && (
        <div className="branch risk">
          <Flag size={14} />
          提前结局 · {n.risk.chance}%
          <Handle position={Position.Right} type="source" id={'risk:' + id} isConnectable={false} />
        </div>
      )}
      {n.ports.length === 1 && outlet(0)}
      {isMulti(n.kind) && n.ports.length < 256 && (
        <Handle
          type="source"
          position={Position.Right}
          id={'new:' + id}
          className="new-branch"
          title="新增分支 · 点击或拖出连线"
          onClick={(e) => quick(e, 'new:' + id)}
        >
          <Plus size={13} />
        </Handle>
      )}
    </div>
  )
}
export function Link(props: EdgeProps) {
  const [path, x, y] = getBezierPath({ ...props, curvature: 0.47 })
  return (
    <>
      <BaseEdge id={props.id} path={path} interactionWidth={24} style={props.style} />
      {!props.id.startsWith('risk:') && (
        <EdgeLabelRenderer>
          <button
            data-edge={props.id}
            title="在线上插入节点"
            className={'insert nodrag nopan ' + (props.data?.hint ? 'hint' : '')}
            style={{
              transform: 'translate(-50%, -50%) translate(' + x + 'px,' + y + 'px)',
            }}
            onClick={props.data?.click as () => void}
          >
            <Plus size={14} />
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
export function Mark() {
  return (
    <div className="brand">
      <div className="logo">
        <Layers size={22} strokeWidth={2.4} />
      </div>
      <span>BranchKit</span>
    </div>
  )
}
