import { useState } from 'react'
import { Box, ClipboardList, Globe, UserRound, Users } from 'lucide-react'
import { uid, type Project } from '../../domain/graph'
import { objectProblem, type ProjectObject } from '../../domain/objects'
import { useStudio } from '../../workspace/store'

const presets = new Map([
  ['玩家', UserRound],
  ['人物', Users],
  ['任务', ClipboardList],
])
export function ObjectIcon({ category }: { category?: string }) {
  const Glyph = category ? (presets.get(category) ?? Box) : Globe
  return <Glyph size={16} />
}

export function ObjectForm({
  p,
  object,
  done,
  cancel,
}: {
  p: Project
  object?: ProjectObject
  done: (id: string) => void
  cancel: () => void
}) {
  const edit = useStudio((s) => s.edit)
  const [error, fail] = useState('')
  const [category, setCategory] = useState(object?.category ?? '')
  const categories = [...new Set([...presets.keys(), ...(p.objects ?? []).map((o) => o.category)])]
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name')).trim()
        if (!name) return fail('请输入对象名称')
        const next = { id: object?.id ?? uid(), name, category: category.trim() || '通用' }
        const objects = object
          ? p.objects!.map((o) => (o.id === object.id ? next : o))
          : [...(p.objects ?? []), next]
        const problem = objectProblem({ ...p, objects })
        if (problem) return fail(problem)
        edit((q) => {
          q.objects = objects
        })
        done(next.id)
      }}
    >
      <label>
        对象名称
        <input
          name="name"
          required
          maxLength={32}
          autoFocus
          defaultValue={object?.name}
          placeholder="例如 主角、探险队、城市"
        />
      </label>
      <label>
        对象分类
        <input
          maxLength={24}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="自定义分类，留空为通用"
        />
      </label>
      <div className="object-presets">
        {categories.map((c) => (
          <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            <ObjectIcon category={c} />
            {c}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="row actions">
        <div className="grow" />
        <button type="button" className="secondary" onClick={cancel}>
          取消
        </button>
        <button className="primary">{object ? '保存' : '创建对象'}</button>
      </div>
    </form>
  )
}
