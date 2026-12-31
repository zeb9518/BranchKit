import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { uid, type Project } from '../../domain/graph'
import { attributeTarget, type Definition, type ProjectObject } from '../../domain/objects'
import './quick.css'

type Props = {
  p: Project
  apply: (addition: Definition) => void
  owner?: ProjectObject
  cancel: () => void
  query?: string
  standalone?: boolean
}

export function QuickAttribute({ p, apply, owner, cancel, query, standalone }: Props) {
  const [text, setText] = useState('')
  const inline = query === undefined
  const raw = (query ?? text).trim()
  const target = attributeTarget(p, raw, owner)
  const help = owner ? '输入属性名' : '输入「对象.属性」同时创建，单独输入名称可建全局变量。'
  if (!inline && !raw) return <small className="quick-tip">{help}</small>
  if (!inline && target.existing) return null
  const title = target.objectName ? target.objectName + ' · ' + target.name : target.name
  return (
    <form
      className={'quick-attribute' + (inline ? ' inline' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if ('error' in target) return
        if (target.existing) {
          if (!standalone) apply({ variable: target.existing })
          return
        }
        const value = Number(new FormData(e.currentTarget).get('value'))
        if (!Number.isFinite(value)) return
        const object =
          target.objectName && !target.object
            ? { id: uid(), name: target.objectName, category: '通用' }
            : undefined
        const objectId = object?.id ?? target.object?.id
        apply({
          object,
          variable: { id: uid(), name: target.name, value, ...(objectId ? { objectId } : {}) },
        })
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') {
          e.stopPropagation()
          e.preventDefault()
          cancel()
        }
      }}
    >
      {inline && (
        <div className="quick-input">
          <input
            aria-label={owner ? '属性名称' : '变量名称'}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={owner ? '属性名称' : '对象.属性 或 变量名'}
            required
          />
          <button type="button" className="icon" aria-label="取消添加" onClick={cancel}>
            <X size={15} />
          </button>
        </div>
      )}
      {!raw ? (
        <small>{help}</small>
      ) : 'error' in target ? (
        <small role="alert">{target.error}</small>
      ) : target.existing ? (
        <small>
          {standalone ? '已存在同名属性' : '使用已有属性'}「{title}」
        </small>
      ) : (
        <div className="quick-preview">
          <Plus size={14} />
          <span>
            {target.objectName ? (target.object ? '添加属性' : '新建对象和属性') : '新建全局变量'}{' '}
            <strong>{title}</strong>
          </span>
        </div>
      )}
      <div className="quick-actions">
        {!target.existing && (
          <label>
            初始值
            <input
              type="number"
              aria-label="初始值"
              step="any"
              name="value"
              defaultValue={0}
              required
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        <button className="primary" disabled={'error' in target || !!(standalone && target.existing)}>
          {target.existing ? '使用' : inline ? '保存' : '创建并使用'}
        </button>
      </div>
    </form>
  )
}

export function AddAttribute({
  p,
  apply,
  choice = false,
}: {
  p: Project
  apply: Props['apply']
  choice?: boolean
}) {
  const [editing, show] = useState(false)
  return editing ? (
    <QuickAttribute p={p} apply={apply} cancel={() => show(false)} />
  ) : (
    <button className={choice ? 'add-condition' : 'secondary wide'} onClick={() => show(true)}>
      <Plus size={15} />
      {choice ? '添加条件' : '添加变量'}
    </button>
  )
}
