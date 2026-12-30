import type { NodePreset } from '../shared/NodeBadge'

export const dragType = 'application/branchkit'
export function startDrag(event: React.DragEvent, kind: NodePreset | 'note') {
  event.dataTransfer.setData(dragType, kind)
  event.dataTransfer.effectAllowed = 'copy'
}
