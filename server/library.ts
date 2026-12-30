import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  rmSync,
  existsSync,
} from 'node:fs'
import { parseFile, toFile } from '../src/domain/projectFile.ts'
import type { Project } from '../src/domain/graph.ts'

// Keep local work outside the dev server's static file tree.
export function library(root: string) {
  const home = resolve(
    process.env.BRANCHKIT_HOME ||
      join(homedir(), '.branchkit', createHash('sha256').update(root).digest('hex').slice(0, 16)),
  )
  const inbox = join(home, 'incoming'),
    snapshot = join(home, 'editor.json'),
    exportsDir = join(home, 'exports')
  for (const path of [inbox, exportsDir]) mkdirSync(path, { recursive: true, mode: 0o700 })
  function save(path: string, value: unknown) {
    const tmp = path + '.' + randomUUID()
    writeFileSync(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
    renameSync(tmp, path)
  }
  function incoming(): Project[] {
    return readdirSync(inbox)
      .filter((s) => s.endsWith('.json'))
      .map((s) => parseFile(JSON.parse(readFileSync(join(inbox, s), 'utf8'))))
  }
  function update(projects: Project[]) {
    save(snapshot, projects)
    const ids = new Set(projects.map((p) => p.id))
    for (const p of incoming()) if (ids.has(p.id)) rmSync(join(inbox, p.id + '.json'), { force: true })
  }
  function all() {
    const projects: Project[] = existsSync(snapshot) ? JSON.parse(readFileSync(snapshot, 'utf8')) : []
    return [...projects, ...incoming().filter((a) => !projects.some((b) => b.id === a.id))]
  }
  function enqueue(p: Project) {
    const item = toFile({ ...p, id: randomUUID() })
    if (JSON.stringify(item).length > 1500000) throw Error('项目过大，请精简内容')
    save(join(inbox, item.project.id + '.json'), item)
    return item.project
  }
  return { home, exportsDir, all, incoming, update, enqueue }
}
