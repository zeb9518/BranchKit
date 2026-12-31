import { effectsLabel } from '../domain/effects.ts'
import { qualifiedVariables } from '../domain/objects.ts'
import { ArrowLeft, ArrowRight, ArrowUpLeft, Pencil } from 'lucide-react'
import { labels, type Block, type Project } from '../domain/graph'
import { useMemo } from 'react'
import { playerFor } from '../player/extension'
import { conditionLabel, nodeCondition } from '../domain/conditions'
import { dialogueLines } from './Cards'
import type { Neighbors, Route } from './links'
import { Badge } from '../shared/NodeBadge'

export function RouteReview({
  project,
  node,
  links,
  follow,
  back,
  edit,
}: {
  project: Project
  node: Block
  links: Neighbors
  follow: (id: string) => void
  back?: () => void
  edit: () => void
}) {
  const variables = qualifiedVariables(project)
  const samples = useMemo(() => playerFor(project)?.sampleOutcomes(node), [node, project])
  function list(rows: Route[], incoming: boolean) {
    if (!rows.length) return null
    const Icon = incoming ? ArrowLeft : ArrowRight
    return (
      <details open={!incoming || !links.outgoing.length || rows.length < 4}>
        <summary>
          {incoming ? '来路' : '去向'} · {rows.length}
        </summary>
        {rows.map(({ from, to, port, visible }) => {
          const next = incoming ? from : to
          const example = !incoming && samples?.get(port.id)
          const reply = port.reply?.trim() || (example && example.reply)
          const failure = port.failure?.trim() || (example && example.failure)
          const rule = port.condition && conditionLabel(port.condition, variables)
          const fallback = from.kind === 'event' && from.ports.at(-1)?.id === port.id
          const meta = [
            rule,
            port.effects?.length ? effectsLabel(port.effects, variables) : '',
            from.kind === 'event' && (fallback ? '兜底' : '权重 ' + (port.weight ?? 1)),
            port.cooldown ? '冷却 ' + port.cooldown : '',
            port.probability !== undefined && port.probability + '%',
            from.stage !== to.stage && next.stage,
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <button key={port.id} onClick={() => follow(next.id)} title={'前往' + next.title}>
              <span className="route-label">
                {port.label}
                {!visible && <small>已折叠</small>}
              </span>
              <strong>
                <Icon size={14} />
                {next.title || labels[next.kind]}
              </strong>
              {meta && <small>{meta}</small>}
              {reply && (
                <span className="route-reply">
                  {!port.reply?.trim() && <small>结果示例 · </small>}
                  {reply}
                </span>
              )}
              {failure && (
                <span className="route-reply">
                  <small>{port.failure?.trim() ? '失手时' : '失手示例'} · </small>
                  {failure}
                </span>
              )}
            </button>
          )
        })}
      </details>
    )
  }
  return (
    <div className="route-review">
      <div className="route-actions">
        {back && (
          <button onClick={back}>
            <ArrowUpLeft size={14} />
            上一步
          </button>
        )}
        <button onClick={edit}>
          <Pencil size={13} />
          编辑节点
        </button>
      </div>
      <small>{node.stage || labels[node.kind]}</small>
      <h4>
        <Badge kind={node.kind} />
        {node.title}
      </h4>
      {node.kind === 'condition' && <p>{conditionLabel(nodeCondition(node), variables)}</p>}
      {node.kind === 'effect' && (
        <p>
          {variables.find((v) => v.id === node.variable)?.name} {node.op} {node.value}
        </p>
      )}
      {node.kind === 'loop' && <p>最多循环 {node.value} 次</p>}
      {dialogueLines(node).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      {list(links.incoming, true)}
      {list(links.outgoing, false)}
    </div>
  )
}
