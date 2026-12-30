import { height, outputs, width, type Block, type Port } from '../domain/graph.ts'

export type WireMode = 'local' | 'all' | 'none'
export type Route = { from: Block; to: Block; port: Port; visible: boolean }
export type Neighbors = { incoming: Route[]; outgoing: Route[]; folded: number }

// Only the drawing is filtered. Each port (including parallel choices) remains
// individually addressable in the review panel and in the original project.
export function canvasRoutes(nodes: Block[], mode: WireMode, section?: string) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const links = new Map<string, Neighbors>()
  const drawn: Route[] = []
  for (const n of nodes) links.set(n.id, { incoming: [], outgoing: [], folded: 0 })
  for (const from of nodes) {
    for (const port of outputs(from)) {
      const to = port.to && byId.get(port.to)
      if (!to) continue
      const gap = to.position.x - from.position.x - width(from.kind)
      const dy = to.position.y + height(to) / 2 - (from.position.y + height(from) / 2)
      const visible =
        (section === undefined || ((from.stage || '') === section && (to.stage || '') === section)) &&
        (mode === 'all' ||
          (mode === 'local' && from.stage === to.stage && gap >= 0 && gap <= 240 && Math.abs(dy) <= 520))
      const route = { from, to, port, visible }
      const source = links.get(from.id)!
      const target = links.get(to.id)!
      source.outgoing.push(route)
      target.incoming.push(route)
      if (visible) drawn.push(route)
      else {
        source.folded++
        target.folded++
      }
    }
  }
  return { links, drawn }
}
