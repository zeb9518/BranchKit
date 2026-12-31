import { useState } from 'react'
import { Braces, ChevronRight, Plus, Settings2 } from 'lucide-react'
import { applyDefinition, objectGroups, type Definition } from '../../domain/objects'
import type { Project, Variable } from '../../domain/graph'
import { useStudio } from '../../workspace/store'
import { Icon } from '../../shared/Icon'
import { ObjectIcon } from './ObjectForm'
import { QuickAttribute } from './QuickAttribute'

export function VariableRow({
  v,
  playing,
  variable,
}: {
  v: Variable
  playing: boolean
  variable: (id: string) => void
}) {
  return (
    <button className="var" disabled={playing} onClick={() => variable(v.id)} title={'编辑 ' + v.name}>
      <Braces size={15} />
      <span>{v.name}</span>
      <small>{v.value}</small>
    </button>
  )
}

export function ObjectShelf({
  p,
  playing,
  variable,
  objects,
  query,
  quick,
  reset,
}: {
  p: Project
  playing: boolean
  variable: (id: string) => void
  objects: (id?: string) => void
  query: string
  quick: boolean
  reset: () => void
}) {
  const edit = useStudio((s) => s.edit)
  const [adding, add] = useState<string | undefined>(quick ? '' : undefined)
  const [folded, fold] = useState(
    () =>
      new Set<string>(
        p.variables.filter((v) => !v.objectId).length > 6 && p.objects?.length ? [''] : [],
      ),
  )
  const groups = objectGroups(p, query)
  function save(addition: Definition) {
    edit((q) => applyDefinition(q, addition))
    const owner = addition.variable.objectId ?? ''
    const next = new Set(folded)
    next.delete(owner)
    fold(next)
    add(undefined)
    reset()
  }
  return (
    <div className="object-tree">
      {adding === '' && !playing ? (
        <QuickAttribute p={p} standalone apply={save} cancel={() => add(undefined)} />
      ) : (
        <button className="new-field" disabled={playing} onClick={() => add('')}>
          <Plus size={15} />
          快速添加
        </button>
      )}
      {!p.objects?.length && adding === undefined && (
        <small className="tree-tip">输入「对象.属性」一次创建对象和属性。</small>
      )}
      {groups.map((group) => {
        const collapsed = folded.has(group.id) && !query.trim()
        const owner = p.objects?.find((o) => o.id === group.id)
        return (
          <div className="tree-group" key={group.id}>
            <div className="tree-head">
              <button
                aria-expanded={!collapsed}
                disabled={!!query.trim()}
                onClick={() => {
                  const next = new Set(folded)
                  if (!next.delete(group.id)) next.add(group.id)
                  fold(next)
                }}
              >
                <ChevronRight size={13} />
                <ObjectIcon category={owner?.category} />
                <span>{group.name}</span>
                <small>{group.visible.length}</small>
              </button>
              <Icon
                title={'为' + group.name + '添加' + (owner ? '属性' : '变量')}
                disabled={playing}
                onClick={() => {
                  add(group.id)
                  const next = new Set(folded)
                  next.delete(group.id)
                  fold(next)
                }}
              >
                <Plus />
              </Icon>
            </div>
            {owner && adding === group.id && !playing && (
              <QuickAttribute
                key={group.id}
                p={p}
                owner={owner}
                standalone
                apply={save}
                cancel={() => add(undefined)}
              />
            )}
            {!collapsed &&
              group.visible.map((v) => (
                <VariableRow key={v.id} v={v} playing={playing} variable={variable} />
              ))}
          </div>
        )
      })}
      {!groups.length && <p>没有匹配项</p>}
      <button className="empty-var" disabled={playing} onClick={() => objects()}>
        <Settings2 size={14} />
        批量整理与引用
      </button>
    </div>
  )
}
