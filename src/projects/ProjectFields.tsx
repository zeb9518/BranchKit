import { blank, uid, type Project } from '../domain/graph'
import { freeName } from '../domain/projectFile'
import { useStudio } from '../workspace/store'

export function ProjectFields({ project, copy }: { project?: Project; copy: boolean }) {
  const projects = useStudio((s) => s.projects)
  const name = project?.name ?? ''
  return (
    <>
      <label>
        项目名称
        <input
          autoFocus
          required
          maxLength={32}
          name="name"
          placeholder="给项目起个名字"
          defaultValue={copy ? freeName(projects, name.slice(0, 29) + ' 副本') : name}
        />
      </label>
      <label>
        题材（可选）
        <input
          name="genre"
          maxLength={16}
          defaultValue={project?.genre ?? ''}
          placeholder="例如 修真、人生模拟"
        />
      </label>
    </>
  )
}

export function projectFromForm(data: FormData, action: 'copy' | 'rename' | 'new', source?: Project) {
  const name = String(data.get('name') ?? '').trim()
  const genre = String(data.get('genre') ?? '').trim()
  const projects = useStudio.getState().projects
  if (!name || projects.some((p) => p.name === name && (action !== 'rename' || p.id !== source?.id)))
    return
  if (action === 'new') return blank(name, genre)
  if (!source) return
  if (action === 'copy') return { ...structuredClone(source), id: uid(), name, genre }
  return { ...source, name, genre }
}
