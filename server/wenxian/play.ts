import type { Project } from '../../src/domain/graph.ts'
import { stepBudget } from '../../src/domain/graph.ts'
import { begin, choices, current, proceed, readLines } from '../../src/wenxian/ink.ts'

// MCP walks dialogue until a decision. The seed replays both the life roll and later events.
export function playInk(p: Project, seed: number, picks: number[]) {
  const r = begin(p, seed)
  const trace = []
  let index = 0
  const budget = stepBudget(p)
  for (let i = 0; i < budget; i++) {
    const n = current(p, r)
    const lines = readLines(n, r.life, r.result?.text)
    trace.push({ id: n.id, title: n.title, lines })
    if (!r.final && (r.result || n.kind === 'story')) {
      for (let j = 0; j < Math.max(1, lines.length); j++) proceed(p, r)
      continue
    }
    const options = r.final ? [] : choices(p, r)
    const allowed = options.filter((o) => !o.locked)
    const fallback = allowed.find((o) => o.id === n.timeout?.portId) ?? allowed[0]
    if (r.final || index >= picks.length)
      return {
        seed,
        trace,
        values: r.step.values,
        text: n.text,
        options: options.map((o) => o.label),
        disabledOptions: options.flatMap((o, i) =>
          o.locked ? [{ option: i + 1, reason: o.locked }] : [],
        ),
        blocked: (!r.final && !allowed.length) || undefined,
        timeout:
          n.timeout && fallback
            ? { seconds: n.timeout.seconds, defaultOption: options.indexOf(fallback) + 1 }
            : undefined,
      }
    const pick = picks[index++]
    const selected = pick === 0 && n.timeout ? fallback : options[pick - 1]
    if (!selected || selected.locked) throw Error('这个选择尚不可用')
    for (let j = 0; j < lines.length; j++) proceed(p, r)
    proceed(p, r, selected.id)
  }
  throw Error('超过最大步数')
}
