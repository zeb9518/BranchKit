import { startDrag } from './drag'
import { useState, type RefObject } from 'react'
import {
  Braces,
  ChevronRight,
  GripVertical,
  Keyboard,
  PanelLeftClose,
  Plus,
  Search,
  X,
} from 'lucide-react'
import type { Project } from '../domain/graph'
import { Icon } from '../shared/Icon'
import { Badge, kinds, presetLabels as labels, type NodePreset } from '../shared/NodeBadge'
export function NodeLibrary({
  p,
  playing,
  search,
  add,
  collapse,
  variable,
  help,
}: {
  p: Project
  playing: boolean
  search: RefObject<HTMLInputElement | null>
  add: (k: NodePreset) => void
  collapse: () => void
  variable: (id?: string) => void
  help: () => void
}) {
  const [filter, setFilter] = useState('')
  const bank = (title: string, list: NodePreset[]) => {
    const rows = list.filter((k) => labels[k].includes(filter.trim()))
    return (
      rows.length > 0 && (
        <section>
          <div className="caption">{title}</div>
          {rows.map((k) => (
            <button
              className="library-item"
              key={k}
              disabled={playing || k === 'start'}
              draggable={k !== 'start' && !playing}
              title={k === 'start' ? '已有唯一的开始节点' : '拖到画布或点击添加'}
              onDragStart={(e) => {
                startDrag(e, k)
              }}
              onClick={() => add(k)}
            >
              <Badge kind={k} />
              {labels[k]}
              <GripVertical size={16} />
            </button>
          ))}
        </section>
      )
    )
  }
  return (
    <nav className="library">
      <div className="lib-head">
        <h3>节点库</h3>
        <Icon title="收起侧栏" onClick={collapse}>
          <PanelLeftClose />
        </Icon>
      </div>
      <div className="search">
        <Search size={16} />
        <input
          ref={search}
          placeholder="搜索节点"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {filter ? (
          <button onClick={() => setFilter('')}>
            <X size={14} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </div>
      <div className="scroll">
        {bank('基础节点', ['start', 'story', 'choice', 'timedChoice', 'end'])}
        {bank('逻辑节点', ['condition', 'effect', 'random', 'loop', 'event'])}
        {!kinds.some((k) => labels[k].includes(filter.trim())) && <p>没有匹配的节点</p>}
        <section className="variables">
          <div className="caption">
            项目变量
            <Icon title="添加变量" onClick={() => variable()} disabled={playing}>
              <Plus />
            </Icon>
          </div>
          {p.variables.map((v) => (
            <button key={v.id} className="var" disabled={playing} onClick={() => variable(v.id)}>
              <Braces size={16} />
              <span>{v.name}</span>
              <small>{v.value}</small>
            </button>
          ))}
          {!p.variables.length && (
            <button className="empty-var" disabled={playing} onClick={() => variable()}>
              <Plus size={14} />
              添加变量
            </button>
          )}
        </section>
      </div>
      <button className="help" onClick={help}>
        <Keyboard size={17} />
        操作指南
        <ChevronRight size={14} />
      </button>
    </nav>
  )
}
