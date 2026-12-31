import { qualifiedVariables } from '../domain/objects.ts'
import { conditionLabel } from '../domain/conditions.ts'
import { choiceState } from '../domain/choices.ts'
import { branchLabel } from '../domain/branches.ts'
import { duration, readingTimer, toScene } from './playback.ts'
import { initial, type Project, type Step } from '../domain/graph.ts'

// Single-canvas player shared by the editor preview and the exported H5.
type Rect = { left: number; top: number; right: number; bottom: number }
type Area = { safeArea: Rect; avoidAreas?: Rect[] }
declare const dy:
  | undefined
  | {
      deferFeedReady?: () => () => void
      watchSafeArea?: (listener: (area: Area) => void) => void
      onWindowResize?: (listener: () => void) => void
      onLifecycleChange?: (listener: (s: { visible: boolean }) => void) => void
    }
const project = (window as Window & { branchkit?: Project }).branchkit!
const variables = qualifiedVariables(project)
const sdk = typeof dy === 'undefined' ? undefined : dy
const host = window as Window & {
  phonePreview?: boolean
  branchkitReady?: () => void
  branchkitArt?: Record<string, { background?: string; portrait?: string }>
}
const ready = host.branchkitReady ?? sdk?.deferFeedReady?.()
const cache = new Map<string, HTMLImageElement>()
function art(path?: string) {
  if (!path) return
  if (!cache.has(path)) {
    const img = new Image()
    img.onload = draw
    cache.set(path, img)
    img.src = path
  }
  const image = cache.get(path)!
  return image.naturalWidth ? image : undefined
}
const canvas = document.createElement('canvas')
document.body.appendChild(canvas)
const ctx = canvas.getContext('2d')!
const index = new Map(project.nodes.map((n) => [n.id, n]))
let state: Step = initial(project),
  previous = '',
  page = 0,
  visible = true,
  area: Area | undefined
let hits: { x: number; y: number; w: number; h: number; run: () => void }[] = []
let error = false
const timer = readingTimer()
function progress(choice?: string | null) {
  timer.clear() // A loop can return to the same timed scene.
  try {
    const route = toScene(project, state, choice)
    state = route[route.length - 1]
  } catch {
    error = true
  }
}
function start() {
  timer.clear()
  error = false
  previous = ''
  page = 0
  state = initial(project)
  progress()
}
function font(px: number, weight = 400) {
  ctx.font = weight + ' ' + px + 'px sans-serif'
}
function text(s: string, x: number, y: number, color: string) {
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.fillText(s, x, y)
}
function wrap(value: string, w: number) {
  const lines: string[] = []
  let line = ''
  for (const char of value) {
    if (char === '\n') {
      lines.push(line)
      line = ''
      continue
    }
    if (line && ctx.measureText(line + char).width > w) {
      lines.push(line)
      line = ''
    }
    line += char
  }
  return [...lines, line]
}
function pill(x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}
function draw() {
  const W = window.innerWidth,
    H = window.innerHeight,
    dpr = Math.min(window.devicePixelRatio || 1, 3)
  if (!W || !H) return
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  canvas.style.width = W + 'px'
  canvas.style.height = H + 'px'
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const gradient = ctx.createLinearGradient(0, 0, W, H)
  gradient.addColorStop(0, '#19293e')
  gradient.addColorStop(0.4, '#354b63')
  gradient.addColorStop(0.78, '#111f32')
  gradient.addColorStop(1, '#0d1728')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, W, H)
  const files = host.branchkitArt?.[state.id]
  const bg = art(files?.background),
    portrait = art(files?.portrait)
  if (bg) {
    const k = Math.max(W / bg.width, H / bg.height)
    ctx.drawImage(bg, (W - bg.width * k) / 2, (H - bg.height * k) / 2, bg.width * k, bg.height * k)
    ctx.fillStyle = 'rgba(7,18,28,.62)'
    ctx.fillRect(0, 0, W, H)
  } else {
    // A quiet, non-interactive backdrop for text-only projects.
    const glow = ctx.createRadialGradient(W * 0.78, H * 0.26, 0, W * 0.78, H * 0.26, H * 0.38)
    glow.addColorStop(0, '#ffdaaa66')
    glow.addColorStop(1, '#ffca8d00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ffedc8e0'
    ctx.beginPath()
    ctx.arc(W * 0.78, H * 0.26, Math.min(32, W * 0.079), 0, 2 * Math.PI)
    ctx.fill()
    for (let i = 1; i < 68; i++) {
      ctx.fillStyle = i % 2 ? '#fff8' : '#f9ecbc66'
      ctx.fillRect(
        (i * 137.34) % W,
        (i * i * 78.51) % (H * 0.38),
        (i % 3) * 0.45 + 0.6,
        (i % 3) * 0.45 + 0.6,
      )
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ['#42566b77', '#2b405caa', '#223650cc', '#16273eed'][i]
      ctx.beginPath()
      ctx.moveTo(0, H)
      for (let x = 0; x <= W + 3; x += 3)
        ctx.lineTo(
          x,
          H *
            (0.37 +
              i * 0.06 +
              0.05 * Math.sin(x * 0.011 + i * 3) +
              0.019 * Math.sin(x * 0.037 + i) +
              0.005 * Math.cos(x * 0.143)),
        )
      ctx.lineTo(W, H)
      ctx.fill()
    }
  }
  const inset = sdk && !area
  let left = inset ? 16 : 0,
    top = inset ? 64 : host.phonePreview ? 52 : 0,
    right = inset ? W - 62 : W,
    bottom = inset ? H - 110 : host.phonePreview ? H - 25 : H
  // Restrict the whole dialogue to the largest unobstructed rectangle.
  for (const rect of area ? [area.safeArea, ...(area.avoidAreas ?? [])] : []) {
    if (!rect || ![rect.left, rect.right, rect.top, rect.bottom].every(Number.isFinite)) continue
    if (rect === area?.safeArea) {
      left = Math.max(0, rect.left)
      top = Math.max(0, rect.top)
      right = Math.min(W, rect.right)
      bottom = Math.min(H, rect.bottom)
      continue
    }
    if (rect.left >= right || rect.right <= left || rect.top >= bottom || rect.bottom <= top) continue
    const parts = [
      [left, top, rect.left, bottom],
      [rect.right, top, right, bottom],
      [left, top, right, rect.top],
      [left, rect.bottom, right, bottom],
    ]
    const surface = ([x, y, r, b]: number[]) => Math.max(0, r - x) * Math.max(0, b - y)
    ;[left, top, right, bottom] = parts.sort((a, b) => surface(b) - surface(a))[0]
  }
  const scale = Math.min(1, (right - left) / 330, (bottom - top) / 520)
  if (scale <= 0) return
  const w = Math.min(414, (right - left) / scale - 40),
    h = (bottom - top) / scale - 50
  const ox = (left + right - w * scale) / 2,
    oy = top + 25 * scale
  ctx.translate(ox, oy)
  ctx.scale(scale, scale)
  hits = []
  const n = index.get(state.id)!
  const heading = error ? '暂时无法继续' : n.speaker?.trim() || n.title
  const story = error ? '本次数值无法结算，请重新开始。' : n.text
  const choices = !error && n.kind === 'choice' ? choiceState(n, state.values, variables) : undefined
  const options: { id: string; label: string; reason?: string }[] = choices
    ? choices.options.map(({ port, reason }) => ({ id: port.id, label: port.label, reason }))
    : [{ id: '', label: error || n.kind === 'end' ? '重新开始' : '继续' }]
  if (choices?.blocked) options.push({ id: '', label: '暂无可选项 · 重新开始' })
  const lineHeight = 26
  font(17)
  const lines = wrap(story, w - 40)
  const capacity = Math.max(2, Math.floor((h - 358) / lineHeight))
  const chunks = Math.max(1, Math.ceil(lines.length / capacity))
  const onLast = page >= chunks - 1
  const content = lines.slice(
    Math.min(page, chunks - 1) * capacity,
    (Math.min(page, chunks - 1) + 1) * capacity,
  )
  const timedChoice = choices?.timeout
  const seconds = error || choices?.blocked ? 0 : (n.timeout?.seconds ?? duration(n, content.join('')))
  if (seconds && onLast && !timedChoice) options[0].label = '跳过等待 · ' + seconds + ' 秒'
  const remaining = timer.update(
    timedChoice ? n.id : state.id + ':' + page,
    seconds,
    !visible || document.hidden || (!!timedChoice && !onLast),
    () => {
      if (!onLast) page++
      else {
        previous = timedChoice ? '超时 · ' + timedChoice.label : ''
        page = 0
        progress(timedChoice ? null : undefined)
      }
      draw()
    },
    timedChoice ? draw : undefined,
  )
  const bubbleH = content.length * lineHeight + 38
  const available = Math.max(2, Math.floor((h - 180 - bubbleH) / 64))
  const slots = options.length <= available ? available : available - 1
  if (onLast) page = Math.min(page, chunks - 2 + Math.ceil(options.length / slots))
  const startOption = Math.max(0, page - chunks + 1) * slots
  const buttons = onLast ? options.slice(startOption, startOption + slots) : []
  const more = onLast && startOption + buttons.length < options.length
  const rows = buttons.length + Number(more || !onLast || startOption > 0)
  const first = h - rows * 64
  const y = Math.max(70, Math.min(h * 0.45, first - bubbleH - 106))
  function short(str: string, max: number) {
    const parts = wrap(str, max - 17)
    return parts[0] + (parts.length > 1 ? '…' : '')
  }
  font(21, 650)
  text(short(project.name, w), 1, 15, '#fffbf4')
  font(13, 500)
  if (timedChoice && onLast) {
    const clock = remaining + ' 秒'
    const clockWidth = ctx.measureText(clock).width + 22
    pill(0, 31, clockWidth, 26, 13, remaining <= 3 ? '#ffd3cb' : '#fae2bb')
    text(clock, 11, 44, remaining <= 3 ? '#9c2c25' : '#503819')
    text(
      short('超时选择「' + timedChoice.label + '」', w - clockWidth - 10),
      clockWidth + 10,
      44,
      '#fff6e2',
    )
  } else text(short(n.stage || project.genre || '互动故事', w), 2, 44, '#d6e1f2')
  if (previous && y > 114) {
    font(14)
    const message = short(previous, w - 46),
      mw = ctx.measureText(message).width + 30
    pill(w - mw, y - 46, mw, 35, 16, '#d1f0e8')
    text(message, w - mw + 15, y - 28, '#173942')
  }
  pill(0, y, w, bubbleH + 53, 22, 'rgba(12,24,41,.91)')
  ctx.strokeStyle = '#ffffff2e'
  ctx.lineWidth = 1
  ctx.stroke()
  if (portrait) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(33, y + 33, 17, 0, 2 * Math.PI)
    ctx.clip()
    ctx.drawImage(portrait, 16, y + 16, 34, 34)
    ctx.restore()
  } else {
    pill(18, y + 27, 10, 10, 4, '#f1d1a1')
  }
  font(15, 600)
  text(short(heading, w - (portrait ? 95 : 75)), portrait ? 62 : 38, y + 33, '#f0d3a9')
  font(17)
  content.forEach((s, i) => text(s, 20, y + 72 + i * lineHeight, '#f6f7fb'))
  if (n.kind === 'choice' && onLast && first - y - bubbleH > 94) {
    font(12)
    text('你的选择', 2, first - 21, '#bdcbe0')
    ctx.fillStyle = '#ffffff29'
    ctx.fillRect(66, first - 21, w - 66, 1)
  }
  function button(row: number, label: string, run: () => void, secondary = false, reason?: string) {
    const by = first + row * 64
    if (reason) {
      pill(0, by, w, 53, 16, '#d3d9e2')
      pill(13, by + 12, 29, 29, 10, '#bdc6d2')
      font(13, 650)
      text(branchLabel(row + startOption), 23, by + 27, '#536176')
      font(15, 550)
      text(short(label, w - 65), 54, by + 17, '#4b596c')
      font(12)
      const condition = choices?.options[row + startOption]?.port.condition
      const summary =
        condition && 'rules' in condition && ctx.measureText(reason).width > w - 82
          ? '需要' + conditionLabel(condition, variables)
          : reason
      text(short(summary, w - 65), 54, by + 36, '#536176')
      return
    }
    const letter = !!choices && !choices.blocked && !secondary
    pill(0, by, w, 53, 16, secondary ? '#ffffff14' : letter ? '#f5f6f8' : '#fae2bb')
    if (letter) {
      pill(13, by + 12, 29, 29, 10, '#e1e7f0')
      font(13, 650)
      text(branchLabel(row + startOption), 23, by + 27, '#475b79')
    }
    font(16, 550)
    const labelText = short(label, w - (letter ? 85 : 55))
    text(labelText, letter ? 54 : 19, by + 27, secondary ? '#e5f5f1' : '#182a3e')
    font(23)
    text('›', w - 27, by + 25, secondary ? '#e5f5f1' : '#5c6c82')
    hits.push({ x: ox, y: oy + by * scale, w: w * scale, h: 53 * scale, run })
  }
  buttons.forEach((o, i) =>
    button(
      i,
      o.label,
      () => {
        if (error || n.kind === 'end' || choices?.blocked) start()
        else {
          previous = n.kind === 'choice' ? o.label : ''
          page = 0
          progress(o.id)
        }
      },
      false,
      o.reason,
    ),
  )
  if (!onLast || more) button(buttons.length, onLast ? '更多选项' : '下一页', () => page++, true)
  else if (startOption > 0) button(buttons.length, '返回首组选项', () => (page = chunks - 1), true)
  canvas.setAttribute?.(
    'aria-label',
    [
      heading,
      ...(timedChoice && onLast ? [remaining + ' 秒 · 超时选择 ' + timedChoice.label] : []),
      ...content,
      ...buttons.map((b) => (b.reason ? b.label + '（不可选）' + b.reason : b.label)),
    ].join(' · '),
  )
}
canvas.addEventListener('pointerup', (e) => {
  if (!visible || e.button > 0) return
  const hit = hits.find(
    (a) => e.clientX >= a.x && e.clientX <= a.x + a.w && e.clientY >= a.y && e.clientY <= a.y + a.h,
  )
  if (hit) {
    hit.run()
    draw()
  }
})
start()
if (host.phonePreview) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data !== 'branchkit:restart') return
    start()
    draw()
  })
  // A newly mounted iframe can initially report a zero-size viewport.
  new ResizeObserver(() => draw()).observe(document.documentElement)
}
sdk?.watchSafeArea?.((next) => {
  area = next
  draw()
})
sdk?.onLifecycleChange?.((s) => {
  visible = s.visible !== false
  draw()
})
sdk?.onWindowResize?.(draw)
document.addEventListener('visibilitychange', draw)
window.addEventListener('resize', draw)
draw()
ready?.()
