import { height, width, type Block, type Note, type Point } from '../domain/graph.ts'

type Item = Block | Note
export type Sizes = Record<string, { width: number; height: number }>
export type Axis = 'x' | 'y'
export type Anchor = 0 | 0.5 | 1
export type Guide = { axis: Axis; at: number; from: number; to: number }

function size(n: Item, axis: Axis, sizes: Sizes) {
  if (!('kind' in n)) return axis === 'x' ? n.width : n.height
  return axis === 'x' ? (sizes[n.id]?.width ?? width(n.kind)) : (sizes[n.id]?.height ?? height(n))
}

// Compare in flow coordinates, using a constant hit radius in screen pixels.
export function snapNode(n: Item, raw: Point, others: Item[], sizes: Sizes, zoom: number) {
  const position = { ...raw }
  const guides: Guide[] = []
  for (const axis of ['x', 'y'] as const) {
    const other = axis === 'x' ? 'y' : 'x'
    let distance = 6 / zoom
    let match: Item | undefined
    let at = 0
    for (const ref of others) {
      if (ref.id === n.id) continue
      for (const anchor of [0.5, 0, 1]) {
        const line = ref.position[axis] + anchor * size(ref, axis, sizes)
        const value = line - anchor * size(n, axis, sizes)
        const diff = Math.abs(raw[axis] - value)
        if (diff < distance) {
          distance = diff
          position[axis] = value
          match = ref
          at = line
        }
      }
    }
    if (match)
      guides.push({
        axis,
        at,
        from: Math.min(match.position[other], raw[other]) - 10 / zoom,
        to:
          Math.max(
            match.position[other] + size(match, other, sizes),
            raw[other] + size(n, other, sizes),
          ) +
          10 / zoom,
      })
  }
  return { position, guides }
}

export function alignNodes(nodes: Item[], sizes: Sizes, axis: Axis, anchor: Anchor) {
  if (nodes.length < 2) return
  const min = Math.min(...nodes.map((n) => n.position[axis]))
  const max = Math.max(...nodes.map((n) => n.position[axis] + size(n, axis, sizes)))
  for (const n of nodes) n.position[axis] = min + anchor * (max - min - size(n, axis, sizes))
}

// Keep the two outermost cards fixed and give the interior cards equal gaps.
export function distribute(nodes: Item[], sizes: Sizes, axis: Axis) {
  if (nodes.length < 3) return
  const sorted = [...nodes].sort((a, b) => a.position[axis] - b.position[axis])
  const first = sorted[0],
    last = sorted.at(-1)!
  const span = last.position[axis] + size(last, axis, sizes) - first.position[axis]
  const gap = (span - sorted.reduce((total, n) => total + size(n, axis, sizes), 0)) / (nodes.length - 1)
  let start = first.position[axis] + size(first, axis, sizes) + gap
  for (const node of sorted.slice(1, -1)) {
    node.position[axis] = start
    start += size(node, axis, sizes) + gap
  }
}
