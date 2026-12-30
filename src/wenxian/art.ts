import type { Project } from '../domain/graph.ts'
import { sheets, dimensions, roster } from './atlas.ts'
import { places, cast } from './world.ts'

// Importing a Studio backup changes the project ID but preserves the node IDs.
export function isCampaign(p: Project) {
  return (
    p.id === 'wenxian-v01' ||
    (p.nodes.some((n) => n.id === 'start' && n.title === '凡人问仙') &&
      p.nodes.some((n) => n.id === 'test' && n.title === '山村测灵'))
  )
}

export function artwork(p: Project) {
  const entries: { id: string; kind: 'portrait' | 'background'; label: string; nodes: string[] }[] = []
  for (const [key, label] of Object.entries(places)) {
    const nodes = p.nodes
      .filter((n) => n.visual === key || n.visual?.startsWith(label + ' ·'))
      .map((n) => n.id)
    entries.push({ id: 'bg-' + key, kind: 'background', label, nodes })
  }
  if (p.player) {
    const pages = sheets.map((id) => {
      const frames = roster.flatMap((role) =>
        role.poses
          .filter((f) => f.sheet === id)
          .map((f) => ({ speaker: role.name, pose: f.label, cell: f.cell })),
      )
      const nodes = p.nodes
        .filter((n) =>
          frames.some(
            (f) =>
              n.speaker === f.speaker ||
              [n.text, ...n.ports.flatMap((o) => [o.reply, o.failure])].some((t) =>
                t?.includes(f.speaker),
              ),
          ),
        )
        .map((n) => n.id)
      return {
        id,
        kind: 'atlas' as const,
        label: [...new Set(frames.map((f) => f.speaker))].join(' · '),
        nodes,
        frames,
        ...dimensions(id),
      }
    })
    return [...entries, ...pages]
  }
  for (const [key, label] of Object.entries(cast)) {
    const nodes = p.nodes
      .filter(
        (n) =>
          n.speaker === label ||
          [n.text, ...n.ports.flatMap((o) => [o.reply, o.failure])].some((t) =>
            t?.includes(label + '：'),
          ),
      )
      .map((n) => n.id)
    entries.push({ id: 'portrait-' + key, kind: 'portrait', label, nodes })
  }
  return entries
}

export function artScript(p: Project, base: string) {
  if (!isCampaign(p)) return ''
  const byNode: Record<string, Record<string, string>> = Object.create(null)
  for (const { id, kind, nodes } of artwork(p)) {
    for (const node of nodes) (byNode[node] ??= {})[kind] = base + id + '.webp'
  }
  return 'window.branchkitArt=' + JSON.stringify(byNode).replaceAll('<', '\\u003c') + ';\n'
}
