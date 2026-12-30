import { advance, stepBudget, type Block, type Project, type Step } from '../domain/graph.ts'

export function storyMode(n: Block) {
  return n.timing?.mode ?? 'auto'
}
export function autoSeconds(text: string) {
  return Math.max(3, Math.ceil(Array.from(text.trim()).length / 6) + 1)
}
export function duration(n: Block, text = n.text) {
  if (n.kind !== 'story') return 0
  if (n.timing?.mode === 'timed') return n.timing.seconds
  return storyMode(n) === 'auto' ? autoSeconds(text) : 0
}
export function timingLabel(n: Block) {
  const mode = storyMode(n)
  if (mode === 'manual') return '手动继续'
  if (mode === 'skip') return '自动跳过'
  return (mode === 'timed' ? '定时' : '按字数') + ' · ' + duration(n) + ' 秒'
}

export function isScene(n: Block) {
  return n.kind === 'choice' || n.kind === 'end' || (n.kind === 'story' && storyMode(n) !== 'skip')
}

// Keep every transition for debugging, including automatic conditions and skipped events.
export function toScene(project: Project, current: Step, choice?: string | null, draw = Math.random) {
  const steps: Step[] = []
  const budget = stepBudget(project)
  for (let i = 0; i < budget; i++) {
    current = advance(project, current, i === 0 ? choice : undefined, draw)
    steps.push(current)
    const node = project.nodes.find((n) => n.id === current.id)
    if (!node) throw Error('未找到目标节点')
    if (isScene(node)) return steps
  }
  throw Error('自动推进超出安全步数，请检查循环出口')
}

// The deadline belongs to the scene, independent of redraws and option pagination.
export function readingTimer() {
  let key = '',
    remaining = 0,
    deadline = 0
  let handle: number | undefined, ticker: number | undefined
  let advancePage: () => void
  let onTick: ((seconds: number) => void) | undefined
  function left() {
    return handle === undefined ? remaining : Math.max(0, deadline - performance.now())
  }
  function cancel() {
    window.clearTimeout(handle)
    window.clearTimeout(ticker)
    handle = ticker = undefined
  }
  function scheduleTick() {
    const ms = left()
    if (!onTick || ms <= 1000 || handle === undefined) return
    ticker = window.setTimeout(
      () => {
        scheduleTick()
        onTick?.(Math.ceil(left() / 1000))
      },
      Math.ceil(ms % 1000 || 1000),
    )
  }
  function update(
    id: string,
    seconds: number,
    paused: boolean,
    next: () => void,
    refresh?: (seconds: number) => void,
  ) {
    advancePage = next
    onTick = refresh
    if (id !== key || !seconds) {
      cancel()
      key = id
      remaining = seconds * 1000
    }
    if (paused && handle !== undefined) {
      remaining = left()
      cancel()
    }
    if (seconds && !paused && handle === undefined) {
      deadline = performance.now() + remaining
      handle = window.setTimeout(() => {
        cancel()
        key = ''
        advancePage()
      }, remaining)
      scheduleTick()
    }
    return Math.ceil(left() / 1000)
  }
  return {
    update,
    clear: () => {
      cancel()
      key = ''
    },
  }
}
