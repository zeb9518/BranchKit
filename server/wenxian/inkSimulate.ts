import { writeFileSync } from 'node:fs'
import { inkProject } from '../../src/wenxian/inkProject.ts'
import { begin, current, proceed, readLines, choices } from '../../src/wenxian/ink.ts'
import { draw, realms, roots } from '../../src/wenxian/world.ts'

const project = inkProject()
export function runInk(seed: number, random = false) {
  const r = begin(project, seed),
    s = r.life
  const rng = { rng: (seed ^ 0x55123456) >>> 0 }
  const path: string[] = []
  for (let i = 0; i < 500 && !r.final; i++) {
    const n = current(project, r)
    if (r.result || n.kind !== 'choice' || r.page < readLines(n, s).length) {
      proceed(project, r)
      continue
    }
    const options = choices(project, r).filter((o) => !o.locked)
    if (!options.length) throw Error('没有选项 ' + seed + ' / ' + n.id)
    const first = options[0]
    let pick = first
    if (['break', 'thunder'].includes(n.id))
      pick = options.sort((a, b) => (b.rule?.chance ?? 0) - (a.rule?.chance ?? 0))[0]
    else if (random || n.id === 'school') pick = options[Math.floor(draw(rng) * options.length)]
    else if (['meditate', 'spring', 'dark-2'].includes(n.id))
      pick = options.find((o) => o.action === 1) ?? first
    else if ((first.rule?.chance ?? 100) < 55) pick = options.at(-1)!
    path.push(pick.id)
    proceed(project, r, pick.id)
  }
  if (!r.final) throw Error('无法结算 ' + seed)
  return { r, path }
}

if (import.meta.main) {
  const n = Number(process.argv[2] ?? 3000)
  const data = [false, true].map((random) => {
    const ends: Record<string, number> = {},
      peaks: Record<string, number> = {},
      examples: Record<string, number> = {},
      quests: Record<string, number> = {},
      visits: Record<string, number> = {}
    const record = (counts: Record<string, number>, k: string) => (counts[k] = (counts[k] ?? 0) + 1)
    for (let i = 1; i <= n; i++) {
      const { r } = runInk(i, random)
      const s = r.life
      record(ends, s.end!)
      record(peaks, realms[s.peak])
      examples[s.end!] ??= i
      if (s.end === 'ascended') examples[roots[s.root].name + '飞升'] ??= i
      for (const [k, v] of Object.entries(s.quests)) if (v.status === '完成') record(quests, k)
      for (const row of s.log) record(visits, row.id)
    }
    console.log({ random, n, ends, peaks, examples, quests, events: Object.keys(visits).length })
    return { random, n, ends, peaks, examples, quests, visits }
  })
  writeFileSync('games/wenxian/ink-simulation.json', JSON.stringify(data, null, 2) + '\n')
}
