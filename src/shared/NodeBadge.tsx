import { Play, BookOpen, Flag, Split, Braces, Dices, ListTree } from 'lucide-react'
import type { Kind } from '../domain/graph'
const icons = {
  start: Play,
  story: BookOpen,
  end: Flag,
  condition: Split,
  choice: ListTree,
  effect: Braces,
  random: Dices,
} satisfies Record<Kind, typeof Play>
export const kinds = Object.keys(icons) as Kind[]
export function Badge({ kind }: { kind: Kind }) {
  const Glyph = icons[kind]
  return (
    <span className={'badge ' + kind}>
      <Glyph size={16} strokeWidth={2.2} fill={kind === 'start' ? 'currentColor' : 'none'} />
    </span>
  )
}
