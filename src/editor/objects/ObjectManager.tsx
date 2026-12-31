import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Braces,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { referenceLabel } from '../../domain/conditions'
import { labels, type Project } from '../../domain/graph'
import { moveAttributes, attributeReferences, objectGroups } from '../../domain/objects'
import { ObjectForm, ObjectIcon } from './ObjectForm'
import { Icon } from '../../shared/Icon'
import { useModal } from '../../shared/useModal'
import { useStudio } from '../../workspace/store'
import { OwnerSelect, VariableForm } from './VariableForm'
import './objects.css'

type Mode = 'list' | 'new' | 'rename' | 'remove' | 'field' | 'move' | 'references'
export function ObjectManager({
  p,
  initial,
  close,
  inspect,
}: {
  p: Project
  initial: string
  close: () => void
  inspect: (id: string) => void
}) {
  const { dialog, dismiss } = useModal(close)
  const edit = useStudio((s) => s.edit)
  const [active, select] = useState(initial)
  const [mode, setMode] = useState<Mode>('list')
  const [query, search] = useState('')
  const [field, setField] = useState('')
  const [selected, check] = useState(new Set<string>())
  const [target, move] = useState('')
  const [error, fail] = useState('')
  const objects = p.objects ?? []
  const current = objects.find((o) => o.id === active)
  const attr = p.variables.find((v) => v.id === field)
  const ownerName = current?.name ?? '全局变量'
  const members = p.variables.filter((v) => (v.objectId ?? '') === active)
  const refs = useMemo(() => attributeReferences(p.nodes), [p.nodes])
  const groups = useMemo(() => objectGroups(p, query), [p.variables, p.objects, query])
  const visible = groups.find((o) => o.id === active)?.visible ?? []
  const destinations = [...objects.map((o) => o.id), ''].filter((id) => id !== active)
  const heading = {
    list: ownerName,
    new: '新建对象',
    rename: '编辑对象',
    remove: '删除对象',
    field: (attr ? '编辑' : '添加') + (current ? '属性' : '变量'),
    move: '批量移动',
    references: attr?.name + ' · 画布引用',
  }
  function open(next: Mode, id = '') {
    setField(id)
    setMode(next)
    check(new Set())
    move(destinations[0] ?? '')
    fail('')
  }
  function done(id: string) {
    select(id)
    search('')
    open('list')
  }
  const back = () => open('list')
  function transfer(remove: boolean) {
    const ids = remove ? new Set(members.map((v) => v.id)) : selected
    const destination = remove ? '' : target
    try {
      const variables = moveAttributes(p, ids, destination)
      edit((q) => {
        q.variables = variables
        if (remove) {
          q.objects = q.objects?.filter((o) => o.id !== active)
          if (!q.objects?.length) delete q.objects
        }
      })
      done(destination)
    } catch (e) {
      fail((e as Error).message + '，请先修改名称。')
    }
  }
  return (
    <dialog
      className="dialog object-manager"
      aria-label="项目对象"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (mode === 'list') dismiss()
        else back()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
    >
      <div className="panel-head">
        <h3>
          <Boxes size={18} />
          项目对象
        </h3>
        <Icon title="关闭对象管理" onClick={dismiss}>
          <X />
        </Icon>
      </div>
      <div className="object-layout">
        <div className="object-shelf">
          <div className="search">
            <Search size={15} />
            <input
              aria-label="搜索对象或属性"
              placeholder="搜索对象或属性"
              value={query}
              onChange={(e) => {
                const value = e.target.value
                search(value)
                const results = objectGroups(p, value)
                if (!results.some((group) => group.id === active)) select(results[0]?.id ?? '')
                back()
              }}
            />
            {query && (
              <Icon
                title="清空搜索"
                onClick={() => {
                  search('')
                  back()
                }}
              >
                <X />
              </Icon>
            )}
          </div>
          <div className="object-nav">
            {groups.map((o) => (
              <button
                key={o.id}
                aria-pressed={o.id === active && mode !== 'new'}
                onClick={() => {
                  select(o.id)
                  back()
                }}
              >
                <ObjectIcon category={o.category} />
                <span>
                  {o.name}
                  {o.category && <small>{o.category}</small>}
                </span>
                <small>{o.visible.length}</small>
              </button>
            ))}
            {!groups.length && <p>没有匹配项</p>}
          </div>
          <button className="secondary" onClick={() => open('new')}>
            <Plus size={15} />
            新建对象
          </button>
        </div>
        <div className="object-detail">
          <div className="object-title">
            {mode === 'list' ? (
              <ObjectIcon category={current?.category} />
            ) : (
              <Icon title="返回属性列表" onClick={back}>
                <ArrowLeft />
              </Icon>
            )}
            <h3>{heading[mode]}</h3>
            {mode === 'list' && current && (
              <>
                <Icon title="编辑对象" onClick={() => open('rename')}>
                  <Pencil />
                </Icon>
                <Icon title="删除对象" onClick={() => open('remove')}>
                  <Trash2 />
                </Icon>
              </>
            )}
          </div>
          {(mode === 'new' || mode === 'rename') && (
            <ObjectForm
              key={mode}
              p={p}
              object={mode === 'rename' ? current : undefined}
              done={done}
              cancel={back}
            />
          )}
          {mode === 'field' && (
            <VariableForm p={p} variable={attr} owner={active} finish={done} cancel={back} />
          )}
          {mode === 'remove' && (
            <div className="object-confirm">
              <p>
                确认删除「{ownerName}」？
                {members.length > 0 &&
                  '其中的 ' + members.length + ' 个属性将转为全局变量，已有节点引用会保留。'}
              </p>
              {error && <p role="alert">{error}</p>}
              <div className="row actions">
                <button className="secondary" onClick={back}>
                  取消
                </button>
                <button className="primary destructive" onClick={() => transfer(true)}>
                  确认删除
                </button>
              </div>
            </div>
          )}
          {mode === 'references' && (
            <div className="object-refs">
              {refs.get(field)?.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    close()
                    inspect(n.id)
                  }}
                >
                  <span>
                    <small>{[n.stage, labels[n.kind]].filter(Boolean).join(' · ')}</small>
                    {n.title}
                  </span>
                  <small>{referenceLabel(n, field)}</small>
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
          )}
          {(mode === 'list' || mode === 'move') && (
            <>
              <div className="object-tools">
                {mode === 'list' ? (
                  <>
                    <small>
                      {visible.length} 个{current ? '属性' : '变量'}
                    </small>
                    <div className="grow" />
                    {!!visible.length && !!destinations.length && (
                      <button className="secondary" onClick={() => open('move')}>
                        <ListChecks size={15} />
                        批量移动
                      </button>
                    )}
                    <button className="primary" onClick={() => open('field')}>
                      <Plus size={15} />
                      {current ? '添加属性' : '添加变量'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="secondary"
                      onClick={() =>
                        check(
                          selected.size === visible.length
                            ? new Set()
                            : new Set(visible.map((v) => v.id)),
                        )
                      }
                    >
                      {selected.size === visible.length ? '取消全选' : '全选'}
                    </button>
                    <OwnerSelect
                      p={p}
                      value={target}
                      exclude={active}
                      change={(id) => {
                        move(id)
                        fail('')
                      }}
                    />
                    <button
                      disabled={!selected.size}
                      className="primary"
                      onClick={() => transfer(false)}
                    >
                      移动 {selected.size} 项
                    </button>
                  </>
                )}
              </div>
              {error && <p role="alert">{error}</p>}
              {visible.length ? (
                <div className="attribute-list">
                  <div className="attribute-row attribute-head">
                    <span>名称</span>
                    <span>初始值</span>
                    <span>画布引用</span>
                  </div>
                  {visible.map((v) => {
                    const count = refs.get(v.id)?.length ?? 0
                    return (
                      <div key={v.id} className="attribute-row">
                        {mode === 'move' ? (
                          <label className="attribute-check">
                            <input
                              type="checkbox"
                              checked={selected.has(v.id)}
                              onChange={() => {
                                const next = new Set(selected)
                                if (!next.delete(v.id)) next.add(v.id)
                                check(next)
                                fail('')
                              }}
                            />
                            {v.name}
                          </label>
                        ) : (
                          <button className="attribute-edit" onClick={() => open('field', v.id)}>
                            <Braces size={15} />
                            <span>{v.name}</span>
                            <Pencil size={13} />
                          </button>
                        )}
                        <span>{v.value}</span>
                        <button
                          className="attribute-links"
                          disabled={!count || mode === 'move'}
                          aria-label={v.name + '的画布引用'}
                          onClick={() => open('references', v.id)}
                        >
                          {count ? count + ' 处' : '—'}
                          {count > 0 && <ArrowRight size={13} />}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="object-empty">
                  <Braces size={26} />
                  <p>{query.trim() ? '没有匹配的属性' : current ? '还没有属性' : '还没有全局变量'}</p>
                  <small>
                    {current
                      ? '添加数值属性，或从全局变量中批量移动。'
                      : '没有指定所属对象的变量会保存在这里。'}
                  </small>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
