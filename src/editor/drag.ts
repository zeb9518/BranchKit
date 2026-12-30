import type { Kind } from '../domain/graph'

export const dragType = 'application/branchkit'
export function startDrag(event: React.DragEvent, kind: Kind | 'note') {
  event.dataTransfer.setData(dragType, kind)
  event.dataTransfer.effectAllowed = 'copy'
}
