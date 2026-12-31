import { ObjectShelf, VariableRow } from './objects/ObjectShelf'
import { startDrag } from './drag'
import { useState, type RefObject } from 'react'
import {
  Boxes,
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
  objects,
  help,
}: {
  p: Project
  playing: boolean
  search: RefObject<HTMLInputElement | null>
  add: (k: NodePreset) => void
  collapse: () => void
  variable: (id?: string) => void
  objects: (id?: string) => void
  help: () => void
}) {
  const globals = p.variables.filter((v) => !v.objectId)
  const [view, setView] = useState<'nodes' | 'objects' | 'quick'>('nodes')
  const shelf = view !== 'nodes'
  function switchView(next: typeof view) {
    setFilter('')
    setView(next)
  }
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
      {!shelf && (
        <button className="compact-objects" aria-label="显示对象" onClick={() => switchView('objects')}>
          <Boxes size={18} />
        </button>
      )}
      <div className="lib-head">
        <div className="library-switch" role="group" aria-label="侧栏内容">
          <button aria-pressed={!shelf} onClick={() => switchView('nodes')}>
            节点库
          </button>
          <button aria-pressed={shelf} onClick={() => switchView('objects')}>
            对象
          </button>
        </div>
        <Icon title="收起侧栏" onClick={collapse}>
          <PanelLeftClose />
        </Icon>
      </div>
      <div className="search">
        <Search size={16} />
        <input
          ref={search}
          placeholder={shelf ? '搜索对象或属性' : '搜索节点'}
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
      <div key={shelf ? 'objects' : 'nodes'} className="scroll">
        {shelf ? (
          <ObjectShelf
            p={p}
            playing={playing}
            variable={variable}
            objects={objects}
            quick={view === 'quick'}
            query={filter}
            reset={() => setFilter('')}
          />
        ) : (
          <>
            {bank('基础节点', ['start', 'story', 'choice', 'timedChoice', 'end'])}
            {bank('逻辑节点', ['condition', 'effect', 'random', 'loop', 'event'])}
            {!kinds.some((k) => labels[k].includes(filter.trim())) && <p>没有匹配的节点</p>}
            <section className="variables">
              <div className="caption">
                全局变量
                <Icon title="添加变量" onClick={() => switchView('quick')} disabled={playing}>
                  <Plus />
                </Icon>
              </div>
              {globals.slice(0, 6).map((v) => (
                <VariableRow key={v.id} v={v} playing={playing} variable={variable} />
              ))}
              {(globals.length > 6 || !!p.objects?.length) && (
                <button className="empty-var" onClick={() => switchView('objects')}>
                  查看全部变量与对象 <ChevronRight size={14} />
                </button>
              )}
              {!globals.length && !p.objects?.length && (
                <button className="empty-var" disabled={playing} onClick={() => switchView('quick')}>
                  <Plus size={14} />
                  添加变量
                </button>
              )}
            </section>
          </>
        )}
      </div>
      <button className="help" onClick={help}>
        <Keyboard size={17} />
        操作指南
        <ChevronRight size={14} />
      </button>
    </nav>
  )
}
