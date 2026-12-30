import { freeName } from '../domain/projectFile.ts'
import { useStudio } from '../workspace/store.ts'
import { inkProject, upgradeLessons } from './inkProject.ts'

export function openCampaign() {
  const { projects, trash, switchTo } = useStudio.getState()
  const p = inkProject()
  const base = p.id
  for (let n = 2; trash.some((project) => project.id === p.id); n++) p.id = base + '-' + n
  if (projects.some((project) => project.id === p.id)) {
    switchTo(p.id)
    useStudio.getState().edit((project) => upgradeLessons(project, p))
    return
  }
  p.name = freeName([...projects, ...trash], p.name)
  switchTo(p.id, p)
}
