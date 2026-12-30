import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  MiniMap,
  useReactFlow,
  useViewport,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  ChevronDown,
  Plus,
  Minus,
  Scan,
  Hand,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Undo2,
  Redo2,
  ShieldCheck,
  Play,
  Search,
  GripVertical,
  Braces,
  Check,
  Workflow,
  Command as CommandIcon,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  LayoutGrid,
  Magnet,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Trash2,
  X,
  PanelsTopLeft,
  Keyboard,
  Folders,
  Smartphone,
  Download,
  StickyNote as NoteIcon,
  Folder,
  Settings2,
  Route,
  Unplug,
  ChevronRight,
  Copy,
} from 'lucide-react'
import {
  type Kind,
  labels,
  demo,
  blank,
  block,
  width,
  height,
  outputs,
  destination,
  uid,
  validate,
  layout,
  type Point,
  type Block,
  type Note,
  canvasItems,
} from './graph'
import { Commands, type Command } from './Commands'
import { snapNode, alignNodes, distribute, type Guide } from './alignment'
import { useStudio } from './store'
import { freeName } from './projectFile'
import { Mark, Card, Link, Badge, kinds, type CardNode } from './Cards'
import { Panel, Inspector, Checks, Player } from './Panels'
import { StickyNote, type NoteNode } from './Note'
import './style.css'
import { Preview, Projects, type LibraryPage } from './Projects'
import { useBridge } from './sync'
import './notes.css'
import { CloudStatus, SettingsButton, SettingsDialog, usePreferences, settings } from './Settings'
import './dark.css'
import { regions, StageEditor } from './Stages'

type CanvasNode = CardNode | NoteNode
const nodeTypes = { card: Card, note: StickyNote },
  edgeTypes = { link: Link }
type Popup = 'commands' | 'new' | 'rename' | 'var' | 'help' | 'copy'
type Pane = 'edit' | 'check' | 'play'
function Icon({
  title,
  children,
  onClick,
  disabled,
  active,
}: {
  title: string
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  active?: boolean
}) {
  const key = (
    {
      选择: 'V',
      平移画布: 'H · 按住空格临时平移',
      自动布局: 'L',
      快捷指令: '⌘ / Ctrl + K',
      放大: '+',
      缩小: '−',
      多选对齐: 'Shift + 点击',
    } as Record<string, string>
  )[title]
  return (
    <button
      aria-pressed={active}
      className={'icon ' + (active ? 'active' : '')}
      title={key ? title + ' (' + key + ')' : title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
function App({ manage, blocked }: { manage: (page: LibraryPage) => void; blocked: boolean }) {
  const [aligning, setAligning] = useState<string[]>()
  const [stage, setStage] = useState<string>()
  const [guides, setGuides] = useState<Guide[]>([])
  const { projects, active, past, future, edit, switchTo, travel, snapping, toggleSnap } = useStudio()
  const p = projects.find((p) => p.id === active)!
  const items = canvasItems(p)
  const rf = useReactFlow<CanvasNode>()
  const { zoom, x: dx, y: dy } = useViewport()
  const [closed, setClosed] = useState(false),
    [handTool, setHand] = useState(false)
  const [space, setSpace] = useState(false)
  const [grid, setGrid] = useState(true)
  const [minimap, setMinimap] = useState(true)
  const hand = handTool || space
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number }>()
  const boxStart = useRef<Point | null>(null)
  function chooseMode(pan: boolean) {
    setHand(pan)
    if (!playing) close()
  }
  const projectButton = useRef<HTMLButtonElement>(null)
  const [filter, setFilter] = useState(''),
    [projectMenu, setProjectMenu] = useState(false)
  const [popup, show] = useState<Popup>(),
    [varId, setVar] = useState('')
  const [pane, setPane] = useState<Pane>(),
    [selected, select] = useState('')
  const ids = aligning ?? (selected ? [selected] : [])
  const [current, setCurrent] = useState('')
  const [menu, setMenu] = useState<{
    port: string
    x: number
    y: number
    drop?: Point
    linked: boolean
  }>()
  const [sizes, measure] = useState<Record<string, { width: number; height: number }>>({})
  const fitted = useRef('')
  useEffect(() => {
    if (fitted.current !== active && items.every((n) => sizes[n.id])) {
      fitted.current = active
      requestAnimationFrame(() => void rf.fitView({ padding: 0.095, maxZoom: 1.12 }))
    }
  }, [active, sizes, p.nodes, p.notes, rf])
  const [moving, move] = useState<Record<string, Point>>({})
  const areas = regions(p.nodes, moving, sizes)
  const [error, setError] = useState(''),
    [saved, setSaved] = useState(() => useStudio.persist.hasHydrated())
  const canvas = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null)
  const picked = p.nodes.find((n) => n.id === selected)
  const pickedNote = p.notes?.find((n) => n.id === selected)
  const variable = p.variables.find((v) => v.id === varId)
  const playing = pane === 'play'
  const issues = pane === 'check' ? validate(p) : []
  const fit = () => void rf.fitView({ duration: 250, padding: 0.095, maxZoom: 1.12 })
  const beforeInspector = useRef<ReturnType<typeof rf.getViewport> | null>(null)
  function close() {
    if (pane === 'edit' && beforeInspector.current) void rf.setViewport(beforeInspector.current)
    beforeInspector.current = null
    setAligning(undefined)
    setGuides([])
    setPane(undefined)
    select('')
    setCurrent('')
    setMenu(undefined)
  }
  function modal(type: Popup, id = '') {
    setSpace(false)
    setMenu(undefined)
    setError('')
    setVar(id)
    setProjectMenu(false)
    show(type)
  }
  function change(id: string, created?: typeof p) {
    switchTo(id, created)
    close()
    setProjectMenu(false)
    show(undefined)
    setFilter('')
    move({})
  }
  function focus(id: string) {
    const n = p.nodes.find((n) => n.id === id)
    if (!n) return
    const rect = canvas.current!.getBoundingClientRect()
    const z = Math.min(1.05, Math.max(0.78, zoom))
    const center = n.position.x + width(n.kind) / 2
    const offset = rect.width > 600 ? 165 : 0
    void rf.setCenter(center + offset / z, n.position.y + 80, { zoom: z, duration: 230 })
  }
  function inspect(id: string, center = false) {
    setAligning(undefined)
    setMenu(undefined)
    setPane('edit')
    select(id)
    setCurrent('')
    if (center) focus(id)
  }
  function openCard(id: string) {
    const bounds = rf.getNode(id)
    if (!bounds || !('kind' in bounds.data.block)) return
    const pt = rf.flowToScreenPosition(bounds.position)
    const overlap = pt.x + width(bounds.data.block.kind) * zoom - (window.innerWidth - 355)
    if (overlap > 0 && canvas.current!.clientWidth > 600) {
      const view = rf.getViewport()
      beforeInspector.current ??= view
      void rf.setViewport({ ...view, x: view.x - overlap })
    }
    inspect(id)
  }
  function test() {
    close()
    if (validate(p).length) {
      setPane('check')
      return
    }
    const start = p.nodes.find((n) => n.kind === 'start')!
    setPane('play')
    setCurrent(start.id)
    focus(start.id)
  }
  function history(undo: boolean) {
    if (playing) return
    travel(undo)
    close()
  }
  function remove(targets: string[]) {
    const deletions = new Set(
      items
        .filter((n) => !('kind' in n && n.kind === 'start') && targets.includes(n.id))
        .map((n) => n.id),
    )
    if (!deletions.size) return
    edit((q) => {
      q.nodes = q.nodes.filter((n) => !deletions.has(n.id))
      if (q.notes) q.notes = q.notes.filter((n) => !deletions.has(n.id))
      for (const n of q.nodes) {
        if (n.risk && deletions.has(n.risk.to)) delete n.risk
        for (const o of n.ports) if (o.to && deletions.has(o.to)) delete o.to
      }
    })
    close()
  }
  function selectNote(id: string) {
    if (playing || hand) return
    if (pane === 'edit') beforeInspector.current = null
    close()
    select(id)
  }
  function addNote(point?: Point, source?: Note) {
    if (playing) return
    beforeInspector.current = null
    chooseMode(false)
    const rect = canvas.current!.getBoundingClientRect()
    const w = source?.width ?? 248,
      h = source?.height ?? 166
    let position = point
      ? { x: point.x - w / 2, y: point.y - 17 }
      : rf.screenToFlowPosition({ x: rect.left + 32, y: rect.top + 65 })
    if (source) position = { x: source.position.x + 28, y: source.position.y + 42 }
    else if (!point) {
      // Prefer free space in the visible canvas. Do not move the author's nodes.
      const end = rf.screenToFlowPosition({ x: rect.right - 18, y: rect.bottom - 85 })
      outer: for (let y = position.y; y + h <= end.y; y += 48) {
        for (let x = position.x; x + w <= end.x; x += 48) {
          if (
            !items.some((n) => {
              const size = sizes[n.id] ?? { width: 248, height: 166 }
              return (
                x + w + 12 > n.position.x &&
                x < n.position.x + size.width + 12 &&
                y + h + 12 > n.position.y &&
                y < n.position.y + size.height + 12
              )
            })
          ) {
            position = { x, y }
            break outer
          }
        }
      }
    }
    const note: Note = {
      id: uid(),
      position,
      width: w,
      height: h,
      text: source?.text ?? '',
      color: source?.color ?? 0,
    }
    edit((q) => {
      ;(q.notes ??= []).push(note)
    })
    select(note.id)
    const screen = rf.flowToScreenPosition(position)
    if (
      screen.x < rect.left ||
      screen.x + w * zoom > rect.right ||
      screen.y < rect.top ||
      screen.y + h * zoom > rect.bottom
    )
      void rf.setCenter(position.x + w / 2, position.y + h / 2, { zoom, duration: 180 })
  }
  function connect(port: string, to?: string) {
    edit((q) => {
      const o = destination(q, port)
      if (o) o.to = to
    })
    setMenu(undefined)
  }
  function add(kind: Kind, point?: Point, portId?: string, pull = false) {
    if (playing) return
    const r = canvas.current!.getBoundingClientRect()
    const pos = point ?? rf.screenToFlowPosition({ x: r.left + r.width * 0.44, y: r.top + r.height / 2 })
    const n = block(
      kind,
      pos.x - width(kind) / 2,
      pos.y - 45,
      ['effect', 'condition'].includes(kind) ? p.variables[0]?.id : undefined,
    )
    if (kind === 'random') n.ports.forEach((o, i) => (o.label = '分支 ' + (i + 1)))
    edit((q) => {
      if (portId)
        n.stage = q.nodes.find(
          (m) => m.ports.some((o) => o.id === portId) || portId === 'new:' + m.id,
        )?.stage
      const port = portId ? destination(q, portId) : undefined
      if (pull) {
        n.position = { x: pos.x, y: pos.y - height(n) / 2 }
        if (snapping) n.position = snapNode(n, n.position, p.nodes, sizes, zoom).position
        // Leave the existing layout untouched, including the old downstream node.
        while (
          q.nodes.some(
            (a) =>
              n.position.x < a.position.x + width(a.kind) + 12 &&
              n.position.x + width(n.kind) + 12 > a.position.x &&
              n.position.y < a.position.y + (sizes[a.id]?.height ?? height(a)) + 12 &&
              n.position.y + height(n) + 12 > a.position.y,
          )
        ) {
          n.position.y += height(n) + 28
        }
      }
      if (port) {
        if (port.to && n.ports.length) n.ports[0].to = port.to
        port.to = n.id
      }
      if (!point && !port)
        while (
          q.nodes.some(
            (a) =>
              Math.abs(a.position.x - n.position.x) < 240 && Math.abs(a.position.y - n.position.y) < 180,
          )
        )
          n.position.y += 210
      q.nodes.push(n)
      if (port && !pull) layout(q)
    })
    setMenu(undefined)
    if (pull) {
      close()
      const pt = rf.flowToScreenPosition(n.position)
      if (
        pt.x + width(n.kind) * zoom > r.right - 15 ||
        pt.y + height(n) * zoom > r.bottom - 20 ||
        pt.y < r.top ||
        pt.x < r.left
      )
        void rf.setCenter(n.position.x + width(n.kind) / 2, n.position.y + height(n) / 2, {
          zoom,
          duration: 220,
        })
    } else if (portId) {
      close()
      requestAnimationFrame(fit)
    } else if (!point) {
      inspect(n.id)
      requestAnimationFrame(
        () => void rf.setCenter(n.position.x + 255, n.position.y + 70, { zoom: 1, duration: 200 }),
      )
    } else close()
  }
  function copy(n: Block) {
    const next = structuredClone(n)
    next.id = uid()
    next.title += ' 副本'
    next.position.x += 35
    next.position.y += 155
    next.ports = next.ports.map((o) => ({ id: uid(), label: o.label }))
    edit((q) => q.nodes.push(next))
    select(next.id)
  }
  function insert(port: string, x: number, y: number, drop?: Point) {
    if (playing || hand) return
    setMenu({
      port,
      drop,
      linked: p.nodes.some((n) => n.ports.some((o) => o.id === port && o.to)),
      x: Math.max(8, Math.min(innerWidth - 195, x - 80)),
      y: Math.max(8, Math.min(innerHeight - 378, y + 8)),
    })
  }
  function submit(form: HTMLFormElement) {
    const data = new FormData(form),
      name = String(data.get('name') ?? '').trim(),
      genre = String(data.get('genre') ?? '').trim()
    if (!name) {
      setError('请输入名称')
      return
    }
    if (popup === 'var') {
      if (p.variables.some((v) => v.id !== varId && v.name === name)) {
        setError('变量名已存在')
        return
      }
      const v = { id: varId || uid(), name, value: Number(data.get('value')) }
      edit((q) => {
        if (variable) q.variables = q.variables.map((item) => (item.id === varId ? v : item))
        else q.variables.push(v)
        const n = q.nodes.find((a) => a.id === selected)
        if (n && !n.variable && ['condition', 'effect'].includes(n.kind)) n.variable = v.id
      })
    } else {
      if (projects.some((q) => q.name === name && (popup !== 'rename' || q.id !== active))) {
        setError('项目名称已存在')
        return
      }
      if (popup === 'rename')
        edit((q) => {
          q.name = name
          q.genre = genre
        })
      else {
        const q =
          popup === 'copy' ? { ...structuredClone(p), id: uid(), name, genre } : blank(name, genre)
        change(q.id, q)
      }
    }
    show(undefined)
  }
  useEffect(() => {
    function ok() {
      setSaved(true)
    }
    function fail() {
      setSaved(false)
    }
    addEventListener('saved', ok)
    addEventListener('save-error', fail)
    return () => {
      removeEventListener('saved', ok)
      removeEventListener('save-error', fail)
    }
  }, [])
  function arrange() {
    edit(layout)
    requestAnimationFrame(fit)
  }
  function fitSelected() {
    if (ids.length)
      void rf.fitView({ nodes: ids.map((id) => ({ id })), padding: 0.24, maxZoom: 1.35, duration: 230 })
    else fit()
  }
  function selectAll() {
    chooseMode(false)
    setAligning(items.map((n) => n.id))
  }
  function toggleAlign() {
    chooseMode(false)
    if (!aligning) setAligning(ids)
  }
  function dragState(n: CanvasNode, alt: boolean) {
    const group = aligning?.includes(n.id) ? aligning : [n.id]
    const { position, guides } =
      snapping && !alt
        ? snapNode(
            n.data.block,
            n.position,
            items.filter((o) => !group.includes(o.id)),
            sizes,
            zoom,
          )
        : { position: n.position, guides: [] }
    const positions: Record<string, Point> = {}
    for (const m of items)
      if (group.includes(m.id))
        positions[m.id] = {
          x: m.position.x + position.x - n.data.block.position.x,
          y: m.position.y + position.y - n.data.block.position.y,
        }
    return { positions, guides }
  }
  function boxDown(e: React.PointerEvent<HTMLDivElement>) {
    if (
      playing ||
      hand ||
      e.button !== 0 ||
      !e.isPrimary ||
      !(e.target as HTMLElement).classList.contains('react-flow__pane')
    )
      return
    boxStart.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function boxMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = boxStart.current
    if (!start) return
    const left = Math.min(start.x, e.clientX),
      top = Math.min(start.y, e.clientY)
    const w = Math.abs(e.clientX - start.x),
      h = Math.abs(e.clientY - start.y)
    if (w < 4 && h < 4 && !box) return
    setBox({ left, top, width: w, height: h })
    const a = rf.screenToFlowPosition({ x: left, y: top }),
      b = rf.screenToFlowPosition({ x: left + w, y: top + h })
    const hits = items.filter(
      (n) =>
        n.position.x < b.x &&
        n.position.x + ('kind' in n ? width(n.kind) : n.width) > a.x &&
        n.position.y < b.y &&
        n.position.y + ('kind' in n ? (sizes[n.id]?.height ?? height(n)) : n.height) > a.y,
    )
    setPane(undefined)
    select('')
    setAligning(hits.map((n) => n.id))
  }
  function boxEnd() {
    if (!boxStart.current) return
    boxStart.current = null
    if (!box || !aligning?.length) close()
    setBox(undefined)
  }
  function zoomBy(direction: number) {
    void (direction > 0 ? rf.zoomIn() : rf.zoomOut())
  }
  const commands: Command[] = [
    { title: '选择与框选', key: 'V', run: () => chooseMode(false) },
    { title: '平移画布', key: 'H', run: () => chooseMode(true) },
    { title: '适应全部节点', key: 'F', run: fit },
    { title: '定位选中节点', key: 'Shift F', run: fitSelected },
    { title: '恢复 100% 缩放', key: '0', run: () => void rf.zoomTo(1) },
    { title: '放大画布', key: '+', run: () => zoomBy(1) },
    { title: '缩小画布', key: '−', run: () => zoomBy(-1) },
    { title: (grid ? '隐藏' : '显示') + '网格', key: 'G', run: () => setGrid(!grid) },
    { title: (minimap ? '隐藏' : '显示') + '缩略图', key: 'M', run: () => setMinimap(!minimap) },
    { title: (closed ? '显示' : '收起') + '节点库', key: 'B', run: () => setClosed(!closed) },
    { title: '全部项目 · 导入与管理', run: () => manage('list') },
    { title: '导出项目与剧本', run: () => manage('export') },
    { title: '手机预览', run: () => manage('preview') },
    { title: '新建项目', run: () => modal('new') },
    { title: '系统设置 · 外观与云端同步', run: settings },
    { title: '操作指南', key: '?', run: () => modal('help') },
  ]
  if (!playing) {
    const mod = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'
    commands.unshift(
      { title: '创建分区', run: () => setStage('') },
      { title: '添加便签', key: 'N', run: () => addNote() },
      { title: '运行测试', key: mod + ' Enter', run: test },
      {
        title: '校验流程',
        run: () => {
          close()
          setPane('check')
        },
      },
      { title: '多选对齐', run: toggleAlign },
      { title: '自动布局', key: 'L', run: arrange },
      { title: (snapping ? '关闭' : '开启') + '对齐吸附', key: 'S', run: toggleSnap },
      { title: '全选节点', key: mod + ' A', run: selectAll },
    )
    if (pickedNote)
      commands.push({ title: '复制便签', key: mod + ' D', run: () => addNote(undefined, pickedNote) })
    if (picked && picked.kind !== 'start')
      commands.push({ title: '复制选中节点', key: mod + ' D', run: () => copy(picked) })
    for (const k of kinds)
      if (k !== 'start')
        commands.push({
          title: '添加节点 · ' + labels[k],
          run: () => {
            chooseMode(false)
            add(k)
          },
        })
  }
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (blocked || e.isComposing) return
      if (stage !== undefined) {
        if (e.key === 'Escape') setStage(undefined)
        return
      }
      if (e.key === 'Escape') {
        if (popup) show(undefined)
        else if (projectMenu) setProjectMenu(false)
        else if (menu) setMenu(undefined)
        else {
          close()
          setBox(undefined)
          boxStart.current = null
        }
        return
      }
      if (
        popup ||
        projectMenu ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
      )
        return
      if (menu) {
        if ((e.key === 'Delete' || e.key === 'Backspace') && menu.linked) connect(menu.port)
        return
      }
      const k = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey) {
        if (k === 'k') {
          e.preventDefault()
          modal('commands')
          return
        }
        if (playing) return
        if (k === 'z') {
          e.preventDefault()
          history(!e.shiftKey)
        }
        if (k === 'a') {
          e.preventDefault()
          selectAll()
        }
        if (k === 'd' && pickedNote) {
          e.preventDefault()
          addNote(undefined, pickedNote)
        }
        if (k === 'd' && picked && picked.kind !== 'start') {
          e.preventDefault()
          copy(picked)
        }
        if (k === 'enter') {
          e.preventDefault()
          test()
        }
        return
      }
      if (e.altKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        setSpace(true)
        return
      }
      if (e.repeat && !k.startsWith('arrow') && !['+', '-', '='].includes(k)) return
      if (k === '?') {
        modal('help')
        return
      }
      if (k === 'v') chooseMode(false)
      if (k === 'h') chooseMode(true)
      if (k === 'g') setGrid(!grid)
      if (k === 'm') setMinimap(!minimap)
      if (k === 'b') setClosed(!closed)
      if (k === '0') void rf.zoomTo(1)
      if (k === '+' || k === '=') zoomBy(1)
      if (k === '-') zoomBy(-1)
      if (k === 'f') e.shiftKey ? fitSelected() : fit()
      if (playing) return
      const arrow = (
        { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<
          string,
          number[]
        >
      )[k]
      if (arrow && ids.length && !hand) {
        e.preventDefault()
        edit((q) => {
          for (const n of canvasItems(q))
            if (ids.includes(n.id)) {
              n.position.x += arrow[0] * (e.shiftKey ? 10 : 1)
              n.position.y += arrow[1] * (e.shiftKey ? 10 : 1)
            }
        }, 'nudge:' + ids.join())
        return
      }
      if (k === 'n') addNote()
      if (k === 's') toggleSnap()
      if (k === 'l') arrange()
      if (e.key === 'Delete' || e.key === 'Backspace') {
        remove(ids)
      }
      if (k === '/') {
        e.preventDefault()
        setClosed(false)
        setTimeout(() => search.current?.focus())
      }
    }
    function release(e: KeyboardEvent) {
      if (e.code === 'Space') setSpace(false)
    }
    function reset() {
      setSpace(false)
      setBox(undefined)
      boxStart.current = null
    }
    addEventListener('keydown', keyboard)
    addEventListener('keyup', release)
    addEventListener('blur', reset)
    return () => {
      removeEventListener('keydown', keyboard)
      removeEventListener('keyup', release)
      removeEventListener('blur', reset)
    }
  })
  const nodes: CardNode[] = p.nodes.map((n) => ({
    id: n.id,
    type: 'card',
    measured: sizes[n.id],
    position: moving[n.id] ?? n.position,
    selected: n.id === selected,
    data: {
      block: n,
      marked: !!aligning?.includes(n.id),
      quick:
        playing || hand
          ? undefined
          : (port, screen) => {
              const point = rf.screenToFlowPosition(screen)
              insert(port, screen.x, screen.y, { x: point.x + 75, y: point.y })
            },
      variable: p.variables.find((v) => v.id === n.variable)?.name,
      problem: issues.some((i) => i.id === n.id),
      running: n.id === current,
      more: () => {
        if (!playing) openCard(n.id)
      },
    },
  }))
  const notes: NoteNode[] = (p.notes ?? []).map((note) => ({
    id: note.id,
    type: 'note',
    position: moving[note.id] ?? note.position,
    measured: sizes[note.id],
    initialWidth: note.width,
    initialHeight: note.height,
    selected: note.id === selected,
    connectable: false,
    dragHandle: '.note-header',
    data: {
      block: note,
      marked: !!aligning?.includes(note.id),
      autoFocus: note.id === selected,
      readOnly: playing || hand,
      focus: () => selectNote(note.id),
      copy: () => addNote(undefined, note),
      remove: () => remove([note.id]),
    },
  }))
  const edges: Edge[] = p.nodes.flatMap((n) =>
    outputs(n)
      .filter((o) => o.to)
      .map((o) => ({
        id: o.id,
        type: 'link',
        source: n.id,
        sourceHandle: o.id,
        style: o.id.startsWith('risk:') ? { stroke: '#d96a7c', strokeDasharray: '6 5' } : undefined,
        target: o.to!,
        data: {
          hint: nodes.length === 2,
          click: () => {
            const el = document.querySelector('[data-edge="' + o.id + '"]')!.getBoundingClientRect()
            insert(o.id, el.left + 10, el.bottom)
          },
        },
      })),
  )
  const bank = (title: string, list: Kind[]) => {
    const rows = list.filter((k) => labels[k].includes(filter.trim()))
    return (
      rows.length > 0 && (
        <section>
          <div className="caption">{title}</div>
          {rows.map((k) => (
            <button
              className="library-item"
              key={k}
              disabled={playing || k === 'start'}
              draggable={k !== 'start' && !playing}
              title={k === 'start' ? '已有唯一的开始节点' : '拖到画布或点击添加'}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/branchkit', k)
                e.dataTransfer.effectAllowed = 'copy'
              }}
              onClick={() => add(k)}
            >
              <Badge kind={k} />
              {labels[k]}
              <GripVertical size={16} />
            </button>
          ))}
        </section>
      )
    )
  }
  return (
    <div className="app">
      <header>
        <Mark />
        <div className="sep" />
        <button
          className="all-projects"
          title="全部项目"
          aria-label="全部项目"
          onClick={() => manage('list')}
        >
          <Folders size={17} />
          <span>全部项目</span>
        </button>
        <span className="hub-divider">/</span>
        <button
          className="project-btn"
          ref={projectButton}
          aria-expanded={projectMenu}
          onClick={() => setProjectMenu(true)}
        >
          <span>{p.name}</span>
          <ChevronDown size={15} />
        </button>
        {p.genre && <span className="genre">{p.genre}</span>}
        <button className="create-project" title="新建项目" onClick={() => modal('new')}>
          <Plus size={15} />
          新建项目
        </button>
        <div className="grow" />
        <CloudStatus saved={saved} />
        <div className="sep" />
        <Icon title="撤销" onClick={() => history(true)} disabled={!past.length || playing}>
          <Undo2 />
        </Icon>
        <Icon title="重做" onClick={() => history(false)} disabled={!future.length || playing}>
          <Redo2 />
        </Icon>
        <SettingsButton />
        <Icon title="手机预览" onClick={() => manage('preview')}>
          <Smartphone />
        </Icon>
        <Icon title="导出项目" onClick={() => manage('export')}>
          <Download />
        </Icon>
        <button
          className="secondary verify"
          onClick={() => {
            close()
            setPane('check')
          }}
        >
          <ShieldCheck size={16} />
          校验
        </button>
        <button
          className="primary"
          onClick={
            playing
              ? () => {
                  close()
                  fit()
                }
              : test
          }
        >
          {playing ? <X size={16} /> : <Play size={15} fill="currentColor" />}
          {playing ? '结束测试' : '运行测试'}
        </button>
      </header>
      <div className="work">
        {!closed && (
          <nav className="library">
            <div className="lib-head">
              <h3>节点库</h3>
              <Icon title="收起侧栏" onClick={() => setClosed(true)}>
                <PanelLeftClose />
              </Icon>
            </div>
            <div className="search">
              <Search size={16} />
              <input
                ref={search}
                placeholder="搜索节点"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              {filter ? (
                <button onClick={() => setFilter('')}>
                  <X size={14} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
            <div className="scroll">
              {bank('基础节点', ['start', 'story', 'choice', 'end'])}
              {bank('逻辑节点', ['condition', 'effect', 'random'])}
              {!kinds.some((k) => labels[k].includes(filter.trim())) && <p>没有匹配的节点</p>}
              <section className="variables">
                <div className="caption">
                  项目变量
                  <Icon title="添加变量" onClick={() => modal('var')} disabled={playing}>
                    <Plus />
                  </Icon>
                </div>
                {p.variables.map((v) => (
                  <button
                    key={v.id}
                    className="var"
                    disabled={playing}
                    onClick={() => modal('var', v.id)}
                  >
                    <Braces size={16} />
                    <span>{v.name}</span>
                    <small>{v.value}</small>
                  </button>
                ))}
                {!p.variables.length && (
                  <button className="empty-var" disabled={playing} onClick={() => modal('var')}>
                    <Plus size={14} />
                    添加变量
                  </button>
                )}
              </section>
            </div>
            <button className="help" onClick={() => modal('help')}>
              <Keyboard size={17} />
              操作指南
              <ChevronRight size={14} />
            </button>
          </nav>
        )}
        <main
          ref={canvas}
          className={hand ? 'hand-mode' : 'select-mode'}
          onPointerDownCapture={boxDown}
          onPointerMove={boxMove}
          onPointerUp={boxEnd}
          onPointerCancel={boxEnd}
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.getData('application/branchkit') === 'note') {
              addNote(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
              return
            }
            const k = e.dataTransfer.getData('application/branchkit') as Kind
            if (!kinds.includes(k) || k === 'start') return
            const line = (e.target as Element).closest('[data-edge],.react-flow__edge')
            const port = line?.getAttribute('data-edge') || line?.getAttribute('data-id') || undefined
            add(
              k,
              rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
              k === 'end' || port?.startsWith('risk:') ? undefined : port,
            )
          }}
        >
          {areas.map((a) => (
            <div
              key={a.name}
              className="stage-region"
              style={{
                left: dx + (a.x - 24) * zoom,
                top: dy + (a.y - 60) * zoom,
                width: (a.r - a.x + 48) * zoom,
                height: (a.b - a.y + 84) * zoom,
                borderColor: a.color + '75',
                background: a.color + '0b',
              }}
            />
          ))}
          <ReactFlow<CanvasNode>
            key={p.id}
            nodes={[...nodes, ...notes]}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={0.2}
            maxZoom={2}
            fitView
            fitViewOptions={{ maxZoom: 1.12, padding: 0.095 }}
            panActivationKeyCode={null}
            selectionKeyCode={null}
            nodeDragThreshold={0}
            disableKeyboardA11y

            nodesDraggable={!playing && !hand}
            nodesConnectable={!playing && !hand}
            elementsSelectable={false}
            panOnDrag={hand}
            panOnScroll={false}
            zoomOnDoubleClick={false}
            deleteKeyCode={null}
            onNodeClick={(e, n) => {
              if (playing || hand) return
              if (e.shiftKey || aligning) {
                const ids = aligning ?? (selected ? [selected] : [])
                close()
                setAligning(ids.includes(n.id) ? ids.filter((id) => id !== n.id) : [...ids, n.id])
              } else if (n.type === 'note') selectNote(n.id)
              else openCard(n.id)
            }}
            onNodesChange={(changes) => {
              const dims: typeof sizes = {}
              for (const c of changes)
                if (c.type === 'dimensions' && c.dimensions) dims[c.id] = c.dimensions
              if (Object.keys(dims).length) measure((s) => ({ ...s, ...dims }))
            }}
            onMoveStart={(event) => {
              if (event) beforeInspector.current = null
            }}
            onNodeDrag={(e, n) => {
              beforeInspector.current = null
              const result = dragState(n, e.altKey)
              move(result.positions)
              setGuides(result.guides)
            }}
            onNodeDragStop={(e, n) => {
              move({})
              setGuides([])
              const original = n.data.block.position
              if (n.position.x === original.x && n.position.y === original.y) return
              const { positions } = dragState(n, e.altKey)
              edit((q) => {
                for (const m of canvasItems(q)) if (positions[m.id]) m.position = positions[m.id]
              })
            }}
            connectOnClick={false}
            connectionRadius={24}
            onConnectEnd={(event, state) => {
              const from = state.fromHandle
              if (state.isValid || from?.type !== 'source' || !from.id || playing || hand) return
              const { clientX: x, clientY: y } =
                'changedTouches' in event ? event.changedTouches[0] : event
              const el = document.elementFromPoint(x, y)
              if (
                !el?.closest('.react-flow__pane') ||
                el.closest('.react-flow__node,.react-flow__panel')
              )
                return
              insert(from.id, x, y, rf.screenToFlowPosition({ x, y }))
            }}
            onConnect={(c) => {
              if (c.sourceHandle && c.source !== c.target) connect(c.sourceHandle, c.target)
            }}
            isValidConnection={(c) =>
              c.source !== c.target && c.target !== p.nodes.find((n) => n.kind === 'start')?.id
            }
            onEdgeClick={(e, edge) => {
              if (playing || hand) return
              if (edge.id.startsWith('risk:')) inspect(edge.source)
              else insert(edge.id, e.clientX, e.clientY)
            }}
          >
            {grid && <Background color="var(--grid-dot,#d4dae5)" gap={20} size={1.05} />}
            {!pane && minimap && (
              <MiniMap
                position="bottom-right"
                zoomable
                pannable
                maskColor="var(--map-mask,rgba(228,233,242,.55))"
                nodeColor={(n) => (n.type === 'note' ? '#edc45c' : 'var(--map-node,#bcc7d9)')}
                nodeBorderRadius={3}
              />
            )}
          </ReactFlow>
          {areas.map((a) => (
            <div
              key={a.name}
              className="stage-label"
              style={{
                left: dx + (a.x - 12) * zoom,
                top: dy + (a.y - 49) * zoom,
                transform: 'scale(' + zoom + ')',
                color: a.color,
              }}
            >
              <button disabled={playing} title="编辑分区" onClick={() => setStage(a.name)}>
                <PanelsTopLeft size={15} />
                {a.name}
              </button>
              <button
                disabled={playing}
                title="选中整个分区"
                onClick={() => {
                  chooseMode(false)
                  setAligning(a.ids)
                }}
              >
                {a.ids.length} 节点
              </button>
            </div>
          ))}
          {stage !== undefined && (
            <StageEditor stage={stage} nodes={p.nodes} ids={ids} close={() => setStage(undefined)} />
          )}
          {box && <div className="selection-box" style={box} />}
          {guides.length > 0 && (
            <svg className="snap-guides" aria-hidden="true">
              {guides.map((g) =>
                g.axis === 'x' ? (
                  <line
                    key="x"
                    x1={dx + g.at * zoom}
                    x2={dx + g.at * zoom}
                    y1={dy + g.from * zoom}
                    y2={dy + g.to * zoom}
                  />
                ) : (
                  <line
                    key="y"
                    y1={dy + g.at * zoom}
                    y2={dy + g.at * zoom}
                    x1={dx + g.from * zoom}
                    x2={dx + g.to * zoom}
                  />
                ),
              )}
            </svg>
          )}
          <div className="canvas-title">
            {closed && (
              <Icon title="展开侧栏" onClick={() => setClosed(false)}>
                <PanelLeftOpen />
              </Icon>
            )}
            <Workflow size={17} />
            主流程<span>{nodes.length} 个节点</span>
          </div>
          {aligning && (
            <div className="alignment-tools">
              <span>{aligning.length < 2 ? '点击至少两个节点' : '已选 ' + aligning.length + ' 个'}</span>
              {(
                [
                  ['左对齐', 'x', 0, AlignHorizontalJustifyStart],
                  ['水平居中', 'x', 0.5, AlignHorizontalJustifyCenter],
                  ['右对齐', 'x', 1, AlignHorizontalJustifyEnd],
                  ['顶部对齐', 'y', 0, AlignVerticalJustifyStart],
                  ['垂直居中', 'y', 0.5, AlignVerticalJustifyCenter],
                  ['底部对齐', 'y', 1, AlignVerticalJustifyEnd],
                ] as const
              ).map(([name, axis, anchor, Glyph]) => (
                <Icon
                  key={name}
                  title={name}
                  disabled={aligning.length < 2}
                  onClick={() =>
                    edit((q) =>
                      alignNodes(
                        canvasItems(q).filter((n) => aligning.includes(n.id)),
                        sizes,
                        axis,
                        anchor,
                      ),
                    )
                  }
                >
                  <Glyph />
                </Icon>
              ))}
              <Icon
                title="水平等距分布"
                disabled={aligning.length < 3}
                onClick={() =>
                  edit((q) =>
                    distribute(
                      canvasItems(q).filter((n) => aligning.includes(n.id)),
                      sizes,
                      'x',
                    ),
                  )
                }
              >
                <AlignHorizontalSpaceBetween />
              </Icon>
              <Icon
                title="垂直等距分布"
                disabled={aligning.length < 3}
                onClick={() =>
                  edit((q) =>
                    distribute(
                      canvasItems(q).filter((n) => aligning.includes(n.id)),
                      sizes,
                      'y',
                    ),
                  )
                }
              >
                <AlignVerticalSpaceBetween />
              </Icon>
              <Icon title="退出对齐" onClick={close}>
                <X />
              </Icon>
            </div>
          )}
          <div className="tools">
            <Icon title="选择" active={!hand} onClick={() => chooseMode(false)}>
              <MousePointer2 fill={!hand ? 'currentColor' : 'none'} />
            </Icon>
            <Icon title="平移画布" active={hand} onClick={() => chooseMode(true)}>
              <Hand />
            </Icon>
            <div className="sep" />
            <button
              className="icon note-tool"
              title="添加便签 (N) · 可拖到画布"
              aria-label="添加便签"
              disabled={playing}
              draggable={!playing}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/branchkit', 'note')
                e.dataTransfer.effectAllowed = 'copy'
              }}
              onClick={() => addNote()}
            >
              <NoteIcon />
            </button>
            <div className="sep" />
            <Icon title="创建分区" disabled={playing} onClick={() => setStage('')}>
              <PanelsTopLeft />
            </Icon>
            <Icon title="缩小" onClick={() => void rf.zoomOut()}>
              <Minus />
            </Icon>
            <button title="恢复 100%" className="zoom" onClick={() => void rf.zoomTo(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <Icon title="放大" onClick={() => void rf.zoomIn()}>
              <Plus />
            </Icon>
            <Icon title="适应画布 (F)" onClick={fit}>
              <Scan />
            </Icon>
            <div className="sep" />
            <button
              className={'icon ' + (snapping ? 'active' : '')}
              title={snapping ? '关闭对齐吸附 · 按住 Alt 暂停' : '开启对齐吸附'}
              aria-label="对齐吸附"
              aria-pressed={snapping}
              onClick={toggleSnap}
            >
              <Magnet />
            </button>
            <Icon title="多选对齐" disabled={playing} active={!!aligning} onClick={toggleAlign}>
              <AlignHorizontalJustifyStart />
            </Icon>
            <Icon title="自动布局" disabled={playing} onClick={arrange}>
              <LayoutGrid />
            </Icon>
            <div className="sep" />
            <button
              className="command-trigger"
              title="快捷指令 (⌘ / Ctrl + K)"
              aria-label="快捷指令"
              onClick={() => modal('commands')}
            >
              <CommandIcon size={15} /> K
            </button>
          </div>
          {pane === 'edit' && picked && (
            <Panel title="节点配置" close={close}>
              <Inspector
                key={picked.id}
                p={p}
                n={picked}
                remove={() => remove([selected])}
                copy={() => copy(picked)}
                variable={() => modal('var')}
              />
            </Panel>
          )}
          {pane === 'check' && (
            <Panel title="流程校验" close={close}>
              <Checks p={p} focus={(id) => inspect(id, true)} run={test} />
            </Panel>
          )}
          {playing && (
            <Panel
              title="运行测试"
              close={() => {
                close()
                fit()
              }}
            >
              <Player
                p={p}
                onStep={(id) => {
                  setCurrent(id)
                  focus(id)
                }}
              />
            </Panel>
          )}
        </main>
      </div>
      {projectMenu && (
        <>
          <div className="mask" onClick={() => setProjectMenu(false)} />
          <div
            className="dropdown project-list"
            style={{
              left: Math.max(
                8,
                Math.min(innerWidth - 294, projectButton.current!.getBoundingClientRect().left),
              ),
              top: projectButton.current!.getBoundingClientRect().bottom + 6,
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') projectButton.current?.focus()
              const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')]
              const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                buttons[(i + buttons.length + (e.key === 'ArrowUp' ? -1 : 1)) % buttons.length]?.focus()
              }
            }}
          >
            <button
              onClick={() => {
                setProjectMenu(false)
                manage('list')
              }}
            >
              <Folders size={16} />
              全部项目 · 管理与导入
            </button>
            <hr />
            {projects.map((q) => (
              <button
                key={q.id}
                className={'project-row ' + (q.id === active ? 'chosen' : '')}
                autoFocus={q.id === active}
                aria-current={q.id === active}
                onClick={() => (q.id === active ? setProjectMenu(false) : change(q.id))}
              >
                <i>
                  <Folder size={16} />
                </i>
                <span>
                  {q.name}
                  <small>
                    {q.genre || '未分类'} · {q.nodes.length} 个节点
                  </small>
                </span>
                {q.id === active && <Check size={15} />}
              </button>
            ))}
            <hr />
            <button onClick={() => modal('new')}>
              <Plus size={16} />
              新建项目
            </button>
            <button disabled={playing} onClick={() => modal('rename')}>
              <Settings2 size={16} />
              项目设置
            </button>
            <button onClick={() => modal('copy')}>
              <Copy size={16} />
              复制当前项目
            </button>
          </div>
        </>
      )}
      {menu && (
        <>
          <div className="mask" onClick={() => setMenu(undefined)} />
          <div className="dropdown" style={{ top: menu.y, left: menu.x }}>
            <div className="caption">
              {menu.linked
                ? '插入节点 · 保留后续'
                : menu.port.startsWith('new:')
                  ? '新增分支并连接'
                  : '新建并连接'}
            </div>
            {kinds
              .filter((k) => k !== 'start' && (!menu.linked || k !== 'end'))
              .map((k) => (
                <button key={k} onClick={() => add(k, menu.drop, menu.port, !!menu.drop)}>
                  <Badge kind={k} />
                  {labels[k]}
                </button>
              ))}
            {menu.linked && (
              <>
                <hr />
                <button onClick={() => connect(menu.port)}>
                  <Unplug size={16} />
                  断开连线
                </button>
              </>
            )}
          </div>
        </>
      )}
      {popup === 'commands' && <Commands actions={commands} close={() => show(undefined)} />}
      {popup && popup !== 'commands' && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show(undefined)
          }}
        >
          <div className="dialog" role="dialog">
            <div className="panel-head">
              <h3>
                {
                  {
                    new: '新建项目',
                    rename: '项目设置',
                    copy: '复制项目',
                    var: variable ? '编辑变量' : '添加变量',
                    help: '操作指南',
                  }[popup]
                }
              </h3>
              <Icon title="关闭" onClick={() => show(undefined)}>
                <X />
              </Icon>
            </div>
            {popup === 'help' ? (
              <div className="guide">
                <h4>
                  <Route size={17} />
                  从创建到测试
                </h4>
                <p>点击顶栏项目名新建或切换项目。项目自动保存在当前浏览器。</p>
                <p>拖动节点到画布。拖到连线上可插入节点，也可点击连线选择插入或断开。</p>
                <p>
                  点击节点编辑内容。右侧圆点可以拖到已有节点或空白处。已有连线会保留后续节点。选项与随机分支卡片下方的「＋」可以单独拉出新分支。
                </p>
                <p>
                  拖动卡片可吸附到其他节点的边缘或中心。按住 Alt 暂停，点击磁铁切换吸附。按住 Shift
                  点选多个节点，或点击底部多选对齐工具。
                </p>
                <p>
                  按 N
                  或拖动底部便签工具添加纯文本便签。拖顶部移动，拖右下角调整大小。便签只在编辑器中显示，不影响流程。
                </p>
                <p>点击校验定位问题。运行测试时选择路径，查看数值和结局。</p>
                <hr />
                <h4>
                  <PanelsTopLeft size={17} />
                  剧情分区
                </h4>
                <p>
                  框选节点后点底部「创建分区」。点击区名修改成员，点击节点数整组选中，拖动任一卡片一起移动。
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    const copy = demo(true)
                    copy.name = freeName(projects, copy.name)
                    change(copy.id, copy)
                  }}
                >
                  <Plus size={15} />
                  从人生分区示例新建项目
                </button>
                <hr />
                <p>V 选择和框选　 H 平移　 空格 临时平移</p>
                <p>F 适应画布　Shift F 定位选中节点　/ 搜索节点</p>
                <p>⌘ / Ctrl + K　快捷指令及全部画布工具</p>
                <p>方向键微调选区，按住 Shift 每次移动 10 格。Delete 删除选中节点，保留开始节点。</p>
                <p>⌘ / Ctrl + Z 撤销　⌘ / Ctrl + Shift + Z 重做</p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  submit(e.currentTarget)
                }}
              >
                <label>
                  {popup === 'var' ? '变量名称' : '项目名称'}
                  <input
                    autoFocus
                    required
                    maxLength={32}
                    name="name"
                    placeholder={popup === 'var' ? '例如 灵力' : '给项目起个名字'}
                    defaultValue={
                      popup === 'var'
                        ? variable?.name
                        : popup === 'rename'
                          ? p.name
                          : popup === 'copy'
                            ? p.name + ' 副本'
                            : ''
                    }
                  />
                </label>
                {popup === 'var' ? (
                  <label>
                    初始值
                    <input
                      name="value"
                      type="number"
                      required
                      step="any"
                      defaultValue={variable?.value ?? 0}
                    />
                  </label>
                ) : (
                  <label>
                    题材（可选）
                    <input
                      name="genre"
                      maxLength={16}
                      defaultValue={popup === 'new' ? '' : p.genre}
                      placeholder="例如 修真、人生模拟"
                    />
                  </label>
                )}
                {error && <p role="alert">{error}</p>}
                <div className="row actions">
                  {variable && popup === 'var' && (
                    <button
                      type="button"
                      className="icon danger"
                      title="删除变量"
                      onClick={() => {
                        if (
                          p.nodes.some(
                            (n) =>
                              n.variable === variable.id && ['condition', 'effect'].includes(n.kind),
                          )
                        ) {
                          setError('仍有节点使用该变量，请先更换引用')
                          return
                        }
                        edit((q) => (q.variables = q.variables.filter((v) => v.id !== varId)))
                        show(undefined)
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                  <div className="grow" />
                  <button className="secondary" type="button" onClick={() => show(undefined)}>
                    取消
                  </button>
                  <button className="primary">
                    {popup === 'new' || popup === 'copy' ? '创建项目' : '保存'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
function Workspace() {
  const active = useStudio((s) => s.active)
  const project = useStudio((s) => s.projects.find((p) => p.id === s.active))
  const [view, setView] = useState<LibraryPage>()
  const online = useBridge()
  const revision = useStudio((s) => s.revision)
  const opened = usePreferences()
  const entry = view ?? (!active ? 'list' : undefined)
  return (
    <>
      {active && (
        <ReactFlowProvider key={active + revision}>
          <App manage={setView} blocked={!!entry || opened} />
        </ReactFlowProvider>
      )}
      {opened && <SettingsDialog online={online} />}
      {entry === 'preview'
        ? project && <Preview project={project} close={() => setView(undefined)} />
        : entry && <Projects entry={entry} online={online} close={() => setView(undefined)} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Workspace />)
