import {
  Play,
  BookOpen,
  Flag,
  Split,
  Braces,
  Dices,
  ListTree,
  Timer,
  Repeat2,
  Shuffle,
} from 'lucide-react'
import { labels } from '../domain/graph'

export const presetLabels = { ...labels, timedChoice: '限时选择' }
export type NodePreset = keyof typeof presetLabels

const icons = {
  start: Play,
  story: BookOpen,
  end: Flag,
  condition: Split,
  choice: ListTree,
  timedChoice: Timer,
  effect: Braces,
  random: Dices,
  loop: Repeat2,
  event: Shuffle,
} satisfies Record<NodePreset, typeof Play>
export const kinds = Object.keys(icons) as NodePreset[]
export function Badge({ kind }: { kind: NodePreset }) {
  const Glyph = icons[kind]
  return (
    <span className={'badge ' + kind}>
      <Glyph size={16} strokeWidth={2.2} fill={kind === 'start' ? 'currentColor' : 'none'} />
    </span>
  )
}
