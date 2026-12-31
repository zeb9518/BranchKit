import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { uid, type Project, type Variable } from '../../domain/graph'
import { usesVariable } from '../../domain/conditions'
import { objectProblem, setOwner } from '../../domain/objects'
import { Select } from '../../shared/Select'
import { useStudio } from '../../workspace/store'

export function OwnerSelect({
  p,
  value,
  change,
  exclude,
}: {
  p: Project
  value: string
  change: (id: string) => void
  exclude?: string
}) {
  const options = [
    { value: '', label: '全局变量' },
    ...(p.objects ?? []).map((o) => ({ value: o.id, label: o.name, hint: o.category })),
  ].filter((o) => o.value !== exclude)
  return (
    <Select
      label={exclude === undefined ? '所属对象' : '移动到'}
      placeholder="选择目标"
      value={value}
      options={options}
      search={options.length > 6 ? '搜索对象' : undefined}
      change={change}
    />
  )
}

export function VariableForm({
  p,
  variable,
  owner = '',
  cancel,
  finish,
}: {
  p: Project
  variable?: Variable
  owner?: string
  cancel: () => void
  finish: (owner: string) => void
}) {
  const edit = useStudio((s) => s.edit)
  const [destination, setDestination] = useState(variable?.objectId ?? owner)
  const [error, fail] = useState('')
  function save(form: HTMLFormElement) {
    const data = new FormData(form)
    const name = String(data.get('name')).trim()
    const value = Number(data.get('value'))
    if (!name) return fail('请输入名称')
    if (!Number.isFinite(value)) return fail('请输入有效数值')
    const v = setOwner({ id: variable?.id ?? uid(), name, value }, destination)
    const variables = variable
      ? p.variables.map((item) => (item.id === v.id ? v : item))
      : [...p.variables, v]
    const problem = objectProblem({ ...p, variables })
    if (problem) return fail(problem)
    edit((q) => {
      q.variables = variables
    })
    finish(destination)
  }
  return (
    <form
      className="attribute-form"
      onSubmit={(e) => {
        e.preventDefault()
        save(e.currentTarget)
      }}
    >
      <label>
        {destination ? '属性名称' : '变量名称'}
        <input
          autoFocus
          required
          maxLength={32}
          name="name"
          placeholder="输入名称"
          defaultValue={variable?.name}
        />
      </label>
      {!!p.objects?.length && (
        <div className="owner-field">
          所属对象
          <OwnerSelect
            p={p}
            value={destination}
            change={(id) => {
              fail('')
              setDestination(id)
            }}
          />
        </div>
      )}
      <label>
        初始值
        <input name="value" type="number" required step="any" defaultValue={variable?.value ?? 0} />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="row actions">
        {variable && (
          <button
            type="button"
            className="icon danger"
            title={variable.objectId ? '删除属性' : '删除变量'}
            onClick={() => {
              if (p.nodes.some((n) => usesVariable(n, variable.id)))
                return fail('仍有节点使用该变量，请先更换引用')
              edit((q) => {
                q.variables = q.variables.filter((v) => v.id !== variable.id)
              })
              finish(variable.objectId ?? '')
            }}
          >
            <Trash2 size={16} />
          </button>
        )}
        <div className="grow" />
        <button className="secondary" type="button" onClick={cancel}>
          取消
        </button>
        <button className="primary">保存</button>
      </div>
    </form>
  )
}
