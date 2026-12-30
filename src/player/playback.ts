import { advance, type Block, type Project, type Step } from '../domain/graph.ts'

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
export function toScene(project: Project, current: Step, choice?: string, draw = Math.random) {
  const steps: Step[] = []
  for (let i = 0; i < project.nodes.length; i++) {
    current = advance(project, current, i === 0 ? choice : undefined, draw)
    steps.push(current)
    const node = project.nodes.find((n) => n.id === current.id)
    if (!node) throw Error('未找到目标节点')
    if (isScene(node)) return steps
  }
  throw Error('流程存在循环')
}

// A redraw (resize, new image, safe area) must not restart the reading timer.
export function readingTimer() {
  let key = '',
    started = 0,
    remaining = 0,
    handle: number | undefined
  let advancePage: () => void
  function clear() {
    window.clearTimeout(handle)
    handle = undefined
  }
  function update(id: string, seconds: number, paused: boolean, next: () => void) {
    advancePage = next
    if (id !== key || !seconds) {
      clear()
      key = id
      remaining = seconds * 1000
    }
    if (paused && handle !== undefined) {
      remaining = Math.max(0, remaining - (performance.now() - started))
      clear()
    }
    if (!seconds || paused || handle !== undefined) return
    started = performance.now()
    handle = window.setTimeout(() => {
      clear()
      key = ''
      advancePage()
    }, remaining)
  }
  return {
    update,
    clear: () => {
      clear()
      key = ''
    },
  }
}
