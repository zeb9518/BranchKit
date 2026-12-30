import { writeFileSync } from 'node:fs'
import { act, actions, choose, scene, type Action } from '../../src/wenxian/game.ts'
import { birth, draw, limit, realms, roots, type Life } from '../../src/wenxian/world.ts'

export type Policy = '稳健' | '随性' | '冲境'
export function run(seed: number, policy: Policy) {
  const s = birth(seed),
    decisions: (Action | number)[] = []
  const bot = { rng: (seed ^ 0x55aacdef) >>> 0 }
  function random<T>(a: T[]) {
    return a[Math.floor(draw(bot) * a.length)]
  }
  while (!s.end) {
    if (s.turn >= limit) throw Error('回合超限')
    if (!s.event) {
      const a: Action =
        s.v.hp < 45 && policy !== '随性'
          ? 'rest'
          : actions(s).includes('break')
            ? 'break'
            : policy === '冲境'
              ? random(['train', 'train', 'explore', 'chest'])
              : random([
                  'explore',
                  'explore',
                  'explore',
                  'meet',
                  'meet',
                  'train',
                  'train',
                  'trade',
                  'chest',
                ])
      act(s, a)
      decisions.push(a)
    }
    const opts = scene(s)
      .options.map((o, i) => ({ ...o, i }))
      .filter((o) => !o.locked)
    const first = opts[0]
    let i = first.i
    if (s.event === 'break' || s.event === 'thunder')
      i = opts.sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))[0].i
    else if (s.event === 'school' || policy === '随性') i = random(opts).i
    else if (s.event === 'meditate' || s.event === 'spring' || s.event === 'dark-2')
      i = opts.find((x) => x.i === 1)?.i ?? first.i
    else if (policy === '稳健' && (first.chance ?? 100) < 59 && opts.length > 1) i = opts.at(-1)!.i
    choose(s, i)
    decisions.push(i)
  }
  return { s, decisions }
}
type Counts = Record<string, number>
function count(store: Counts, id: string) {
  store[id] = (store[id] ?? 0) + 1
}
function summary(n: number, policy: Policy) {
  const ends: Counts = {},
    peaks: Counts = {},
    reasons: Counts = {},
    complete: Counts = {},
    decisions: Counts = {},
    visits: Counts = {},
    options: Record<string, Counts> = {}
  const samples: Record<string, { seed: number; decisions: (Action | number)[] }> = {}
  let turns = 0
  for (let seed = 1; seed <= n; seed++) {
    const { s, decisions: path } = run(seed, policy)
    const key = s.end!
    count(ends, key)
    count(peaks, realms[s.peak])
    count(decisions, String(s.turn))
    if (['exhausted', 'slain', 'failed'].includes(key)) count(reasons, s.log.at(-1)!.id)
    const save = (k: string) => (samples[k] ??= { seed, decisions: path })
    save(key)
    if (key === 'ascended') save(roots[s.root].name + '飞升')
    for (const [id, q] of Object.entries(s.quests))
      if (q.status === '完成') {
        count(complete, id)
        save(id)
      }
    for (const row of s.log) {
      count(visits, row.id)
      count((options[row.id] ??= {}), row.choice)
    }
    turns += s.turn
  }
  const rates = Object.fromEntries(
    Object.entries(options).map(([id, o]) => [
      id,
      Object.fromEntries(
        Object.entries(o).map(([name, m]) => [name, +((100 * m) / visits[id]).toFixed(2)]),
      ),
    ]),
  )
  const data = {
    policy,
    n,
    settled: Object.values(ends).reduce((a, b) => a + b, 0),
    averageTurns: turns / n,
    ends,
    peaks,
    complete,
  }
  console.log(data)
  return { ...data, decisions, reasons, visits, rates, samples }
}
export function replay(seed: number, steps: (Action | number)[]): Life {
  const s = birth(seed)
  for (const d of steps) typeof d === 'number' ? choose(s, d) : act(s, d)
  return s
}
if (import.meta.main) {
  const n = Number(process.argv[2] ?? 4000)
  const summaries = (['稳健', '随性', '冲境'] as const).map((p) => summary(n, p))
  writeFileSync('games/wenxian/simulation.json', JSON.stringify(summaries, null, 2) + '\n')
}
