import type { Block } from '../domain/graph.ts'
import { birth } from './world.ts'
import { scene, treasures } from './game.ts'

// Provide examples for a design review, without rolling or altering a live playthrough.
export function sampleOutcomes(n: Block) {
  const samples = new Map<string, { reply?: string; failure?: string }>()
  if (!n.encounter) return samples
  const life = birth(35)
  life.event = n.encounter
  life.v.realm = /^study[0-6]$/.test(n.id) ? Number(n.id.at(-1)) : 1
  try {
    const { options } = scene(life)
    for (const port of n.ports) {
      if (port.action === undefined) continue
      const opt = options[port.action]
      if (!opt) continue
      const reply = opt.exam
        ? '依灵根亲和与考核结果决定入门身份'
        : opt.chest
          ? treasures.map((t) => t.text).join('\n')
          : opt.good.text
      const failure = opt.exam
        ? n.id === 'retry'
          ? '落选后转为散修'
          : '落选后可以另投一次名帖'
        : opt.bad?.text
      samples.set(port.id, { reply, failure })
    }
  } catch {
    // Imported projects may name an encounter unavailable in this version.
  }
  return samples
}
