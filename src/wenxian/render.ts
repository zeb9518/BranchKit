import type { Project } from '../domain/graph.ts'
import { strToU8, zipSync } from 'fflate'
import { toFile } from '../domain/projectFile.ts'
import { script } from '../export/handoff.ts'
import { artwork } from './art.ts'

export function renderInk(
  template: string,
  project: Project,
  opts: { art?: Record<string, string>; preview?: boolean; start?: string } = {},
) {
  const data = {
    wenxianProject: { ...project, notes: undefined },
    wenxianArt: opts.art,
    inkPreview: opts.preview,
    inkStart: opts.start,
  }
  // Always inject text as data, even for imported dialogue containing script terminators or $&.
  const body = JSON.stringify(data).replaceAll('<', '\\u003c')
  return template.replace('/*BRANCHKIT_DATA*/', () => 'Object.assign(window,' + body + ');')
}
export function inkPackage(template: string, project: Project, art: Record<string, string>) {
  const files: Record<string, Uint8Array> = {}
  const paths: Record<string, string> = {}
  for (const [id, data] of Object.entries(art)) {
    const ext = data.startsWith('data:image/png;')
      ? 'png'
      : data.startsWith('data:image/jpeg;')
        ? 'jpg'
        : 'webp'
    const path = 'assets/' + id + '.' + ext
    files[path] = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0))
    paths[id] = path
  }
  files['play.html'] = strToU8(renderInk(template, project, { art: paths }))
  files['story.branchkit.json'] = strToU8(JSON.stringify(toFile(project), null, 2))
  files['script.md'] = strToU8(script(project))
  const manifest = artwork(project).map((a) => ({ ...a, path: paths[a.id] }))
  for (const id of Object.keys(paths)) {
    const nodes = project.nodes.filter((n) => n.media?.background === id || n.media?.portrait === id)
    if (!nodes.length) continue
    const entry = manifest.find((a) => a.id === id)
    if (entry) entry.nodes = [...new Set([...entry.nodes, ...nodes.map((n) => n.id)])]
    else
      manifest.push({
        id,
        path: paths[id],
        label: nodes[0].media?.character ?? nodes[0].title,
        kind: nodes[0].media?.portrait === id ? 'portrait' : 'background',
        nodes: nodes.map((n) => n.id),
      })
  }
  files['assets.json'] = strToU8(JSON.stringify(manifest, null, 2))
  files['README.md'] = strToU8(
    '解压后保留 assets 目录，打开 play.html 即可离线游玩。用 BranchKit 打开 story.branchkit.json，可编辑对白、目标、循环和事件，直接试玩并重新导出。',
  )
  return zipSync(files, { level: 6 })
}
