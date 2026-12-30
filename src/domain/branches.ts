import type { Block, Port } from './graph.ts'

// Fixed percentages use basis points. Retain the exact fraction for automatic shares.
export function distribution(ports: Port[]) {
  let fixed = 0,
    automatic = 0
  for (const { probability } of ports) {
    if (probability === undefined) automatic++
    else fixed += Math.round(probability * 100)
  }
  const rest = 10000 - fixed
  const error =
    rest < 0
      ? '概率合计超过 100%，请减少 ' + -rest / 100 + '%'
      : !automatic && rest > 0
        ? '概率合计不足 100%，还差 ' + rest / 100 + '%'
        : ''
  const divisor = automatic || 1
  const weights = ports.map(({ probability }) =>
    probability === undefined ? Math.max(0, rest) : Math.round(probability * 100) * divisor,
  )
  const percentages = weights.map((w) => w / (100 * divisor))
  return { percentages, error, automatic, fixed: fixed / 100, weights, total: 10000 * divisor }
}

export function formatPercent(value: number) {
  return (value > 0 && value < 0.01 ? '<0.01' : String(Number(value.toFixed(2)))) + '%'
}

export function randomPort(ports: Port[], sample: number) {
  const { error, weights, total } = distribution(ports)
  if (error) throw Error(error)
  let cumulative = 0
  for (let i = 0; i < ports.length; i++) {
    cumulative += weights[i]
    if (sample < cumulative / total) return ports[i]
  }
  throw Error('随机样本必须在 [0, 1) 范围内')
}

export function branchLabel(index: number) {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1)
}

export function defaultTimeout(n: Block) {
  return { portId: n.ports[0].id, seconds: 10 }
}

export function timeoutPort(n: Block) {
  return n.timeout && n.ports.find((o) => o.id === n.timeout!.portId)
}

export function removePort(n: Block, index: number) {
  const [removed] = n.ports.splice(index, 1)
  if (n.timeout && n.timeout.portId === removed.id) n.timeout.portId = n.ports[0].id
}
