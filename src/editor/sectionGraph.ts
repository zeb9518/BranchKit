import { outputs, type Block, type Port } from '../domain/graph.ts'

export type Section = { name: string; nodes: Block[]; index: number }
export type Crossing = { from: Block; to: Block; port: Port }
export type SectionEdge = { a: Section; b: Section; forward: Crossing[]; reverse: Crossing[] }
export function sectionGraph(nodes: Block[]) {
  const groups = new Map<string, Section>()
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) {
    const name = n.stage || ''
    if (!groups.has(name)) groups.set(name, { name, index: groups.size, nodes: [] })
    groups.get(name)!.nodes.push(n)
  }
  const pairs = new Map<string, SectionEdge>()
  for (const from of nodes)
    for (const port of outputs(from)) {
      const to = port.to && byId.get(port.to)
      if (!to || (from.stage || '') === (to.stage || '')) continue
      const a = groups.get(from.stage || '')!,
        b = groups.get(to.stage || '')!
      const key = [a.index, b.index].sort((x, y) => x - y).join('-')
      if (!pairs.has(key)) pairs.set(key, { a, b, forward: [], reverse: [] })
      const pair = pairs.get(key)!
      ;(pair.a === a ? pair.forward : pair.reverse).push({ from, to, port })
    }
  return { sections: [...groups.values()], edges: [...pairs.values()] }
}

// Acyclic stories can be read in order, with parallel sections sharing a row.
// Keep the existing circular overview for campaigns with loops and backtracking.
export function sectionRows({ sections, edges }: ReturnType<typeof sectionGraph>) {
  if (edges.some((e) => e.reverse.length)) return
  const remaining = new Set(sections)
  const rows: Section[][] = []
  while (remaining.size) {
    const row = sections.filter(
      (s) => remaining.has(s) && !edges.some((e) => e.b === s && remaining.has(e.a)),
    )
    if (!row.length) return
    rows.push(row)
    row.forEach((s) => remaining.delete(s))
  }
  if (rows[0]?.length === 1 && rows.length > 1) return rows
}
