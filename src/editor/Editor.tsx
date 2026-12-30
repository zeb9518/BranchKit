import { usesVariable, defaultRule, setNodeCondition } from '../domain/conditions'
import { defaultCondition } from '../domain/choices'
import { StageRegions, StageLabels, SnapGuides } from './CanvasOverlays'
import { CanvasTools } from './CanvasTools'
import { dragType } from './drag'
import { incomingRoutes, addSideStory } from '../domain/routes'
import { settings } from '../settings/cloudSync'
import { ProjectFields, projectFromForm } from '../projects/ProjectFields'
import { Icon } from '../shared/Icon'
import { Guide as EditorGuide } from './Guide'
import { canvasRoutes, type WireMode } from './links'
import { sectionGraph } from './sectionGraph'
import { SectionMap } from './SectionMap'
import { RouteReview } from './RouteReview'
import { NodeLibrary } from './NodeLibrary'
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import {
  ReactFlow,
  Background,
  MiniMap,
  Position,
  useReactFlow,
  getViewportForBounds,
  type Edge,
  type ReactFlowProps,
  type NodeHandle,
} from '@xyflow/react'
import {
  ChevronDown,
  Plus,
  PanelLeftOpen,
  Undo2,
  Redo2,
  ShieldCheck,
  Play,
  Check,
  Workflow,
  Trash2,
  X,
  PanelsTopLeft,
  Folders,
  BookImage,
  Smartphone,
  Download,
  Folder,
  Settings2,
  Unplug,
  Copy,
} from 'lucide-react'
import {
  demo,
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
} from '../domain/graph'
import { Commands, type Command } from './Commands'
import { snapNode, type Sizes, type Guide } from './alignment'
import { useStudio } from '../workspace/store'
import { freeName } from '../domain/projectFile'
import { Badge, kinds, presetLabels as labels, type NodePreset } from '../shared/NodeBadge'
import { defaultTimeout } from '../domain/branches'
import { Mark, Card, Link, dialogueLines, type CardNode } from './Cards'
import { Player } from '../player/Player'
import { Panel, Inspector, Checks } from './Panels'
import { StickyNote, type NoteNode } from './Note'
import { type LibraryPage } from '../projects/Projects'
import './notes.css'
import { CloudStatus, SettingsButton } from '../settings/Settings'
import { regions, StageEditor } from './Stages'
import { Select } from '../shared/Select'
import { InkPreview } from '../wenxian/InkPreview'

type CanvasNode = CardNode | NoteNode
const minZoom = 0.2
const fitOptions = { maxZoom: 1.12, padding: 0.095 }
const mapColor = (n: { type?: string }) => (n.type === 'note' ? '#edc45c' : 'var(--map-node,#bcc7d9)')

// React Flow mounts every card without handle bounds, even with viewport culling.
// Use the same estimates as auto-layout until a visible card has been measured.
function initialHandles(n: Block): NodeHandle[] {
  const handles: NodeHandle[] = []
  if (n.kind !== 'start')
    handles.push({ type: 'target', position: Position.Left, x: 0, y: height(n) / 2 })
  outputs(n).forEach((port, i, all) =>
    handles.push({
      type: 'source',
      id: port.id,
      position: Position.Right,
      x: width(n.kind),
      y: (height(n) * (i + 1)) / (all.length + 1),
    }),
  )
  return handles
}
const nodeTypes = { card: Card, note: StickyNote },
  edgeTypes = { link: Link }
type Popup = 'commands' | 'new' | 'rename' | 'var' | 'help' | 'copy'
type Pane = 'edit' | 'check' | 'play' | 'review'
export function Editor({ manage, blocked }: { manage: (page: LibraryPage) => void; blocked: boolean }) {
  const [aligning, setAligning] = useState<string[]>()
  const [stage, setStage] = useState<string>()
  const [guides, setGuides] = useState<Guide[]>([])
  const { projects, active, past, future, edit, switchTo, travel, snapping, toggleSnap } = useStudio()
  const p = projects.find((p) => p.id === active)!
  const graph = useMemo(() => sectionGraph(p.nodes), [p.nodes])
  const grouped = graph.sections.filter((s) => s.name).length >= 2
  const [view, setView] = useState<'map' | 'all' | { section: string }>(() => (grouped ? 'map' : 'all'))
  const overview = grouped && view === 'map'
  const section =
    grouped && typeof view === 'object' ? graph.sections.find((s) => s.name === view.section) : undefined
  const localNodes = section?.nodes ?? p.nodes
  const localNotes = useMemo(
    () => (p.notes ?? []).filter((n) => !section || (n.stage || '') === section.name),
    [p.notes, section],
  )
  const items = useMemo(() => [...localNodes, ...localNotes], [localNodes, localNotes])
  useEffect(() => {
    if (typeof view === 'object' && !section) setView(grouped ? 'map' : 'all')
  }, [section, view, grouped])
  const rf = useReactFlow<CanvasNode>()
  const [closed, setClosed] = useState(false),
    [handTool, setHand] = useState(false)
  const [space, setSpace] = useState(false)
  const [grid, setGrid] = useState(true)
  const [minimap, setMinimap] = useState(true)
  const hand = handTool || space
  const [box, setBox] = useState<{
    left: number
    top: number
    width: number
    height: number
  }>()
  const boxStart = useRef<Point | null>(null)
  function chooseMode(pan: boolean) {
    setHand(pan)
    if (!playing) close()
  }
  const projectButton = useRef<HTMLButtonElement>(null)
  const [projectMenu, setProjectMenu] = useState(false)
  const [popup, show] = useState<Popup>(),
    [varId, setVar] = useState('')
  const [pane, setPane] = useState<Pane>(),
    [selected, select] = useState('')
  const ids = aligning ?? (selected ? [selected] : [])
  const [ink, setInk] = useState<{ start?: string }>()
  const [current, setCurrent] = useState('')
  const [menu, setMenu] = useState<{
    port: string
    x: number
    y: number
    drop?: Point
    linked: boolean
  }>()
  const [sizes, measure] = useState<Sizes>({})
  // Keep long campaigns navigable without mounting hundreds of offscreen cards.
  const large = p.nodes.length > 100 || !!p.player
  const canReview = grouped || !!section || large || p.nodes.length >= 30
  const [mode, setWires] = useState<WireMode>()
  const wires = canReview ? (mode ?? 'local') : 'all'
  const [trail, setTrail] = useState<string[]>([])
  const { links, drawn } = useMemo(
    () => canvasRoutes(p.nodes, wires, section?.name),
    [p.nodes, wires, section?.name],
  )
  const canvas = useRef<HTMLDivElement>(null)
  function showSection(first: Block, stage?: string) {
    const narrow = (canvas.current?.clientWidth ?? 0) < 760
    const next = first.kind === 'start' && p.nodes.find((n) => n.id === first.ports[0]?.to)
    const anchor = narrow && next && (stage == null || (next.stage || '') === stage) ? next : first
    const offset = narrow ? width(anchor.kind) / 2 : Math.min(520, canvas.current!.clientWidth / 2 - 40)
    void rf.setCenter(anchor.position.x + offset, anchor.position.y + height(anchor) / 2, {
      zoom: narrow ? 1 : 0.82,
    })
  }
  const nodeOptions = useMemo(
    () =>
      canReview
        ? p.nodes.map((n) => ({
            label: n.title || labels[n.kind],
            value: n.id,
            hint: n.stage,
            lines: [
              ...dialogueLines(n),
              ...n.ports.flatMap((o) => [o.reply, o.failure, o.label]),
              n.speaker,
              n.objective,
            ]
              .filter(Boolean)
              .join('\n')
              .split('\n'),
          }))
        : [],
    [canReview, p.nodes],
  )
  const fitted = useRef('')
  useEffect(() => {
    if (overview) {
      fitted.current = active
      return
    }
    if (fitted.current !== active && (large || items.every((n) => sizes[n.id]))) {
      fitted.current = active
      requestAnimationFrame(() => {
        if (large) showSection(p.nodes.find((n) => n.kind === 'start')!)
        else void rf.fitView(fitOptions)
      })
    }
  }, [active, overview, sizes, p.nodes, p.notes, rf])
  const [moving, move] = useState<Record<string, Point>>({})
  const areas = useMemo(
    () => (overview ? [] : regions(localNodes, moving, sizes)),
    [overview, localNodes, moving, sizes],
  )
  const [error, setError] = useState(''),
    [saved, setSaved] = useState(() => useStudio.persist.hasHydrated())
  const search = useRef<HTMLInputElement>(null)
  const picked = p.nodes.find((n) => n.id === selected)
  const pickedNote = p.notes?.find((n) => n.id === selected)
  const variable = p.variables.find((v) => v.id === varId)
  const playing = pane === 'play'
  const checking = pane === 'check'
  const problems = useMemo(() => new Set(checking ? validate(p).map((i) => i.id) : []), [checking, p])
  const marked = useMemo(() => new Set(aligning), [aligning])
  function fitNodes(selection?: string[]) {
    const options = selection
      ? { duration: 230, padding: 0.24, maxZoom: 1.35 }
      : { duration: 250, ...fitOptions }
    if (!large) {
      void rf.fitView({ ...options, nodes: selection?.map((id) => ({ id })) })
      return
    }
    // Offscreen nodes may never mount. Fit their estimated bounds without waiting for measurements.
    const el = canvas.current!
    const bounds = rf.getNodesBounds(selection ?? rf.getNodes())
    const viewport = getViewportForBounds(
      bounds,
      el.clientWidth,
      el.clientHeight,
      minZoom,
      options.maxZoom,
      options.padding,
    )
    void rf.setViewport(viewport, { duration: options.duration })
  }
  const fit = () => fitNodes()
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
  const conditionPort = useRef<string | undefined>(undefined)
  function modal(type: Popup, id = '', portId?: string) {
    conditionPort.current = portId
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
    move({})
  }
  function focus(id: string) {
    const n = p.nodes.find((n) => n.id === id)
    if (!n) return
    const rect = canvas.current!.getBoundingClientRect()
    const z = Math.min(1.05, Math.max(0.78, rf.getZoom()))
    const center = n.position.x + width(n.kind) / 2
    const offset = rect.width > 600 ? 165 : 0
    void rf.setCenter(
      center + offset / z,
      n.position.y + Math.min(height(n) / 2, rect.height / (2 * z) - 90 / z),
      {
        zoom: z,
        duration: 230,
      },
    )
  }
  function navigate(name?: string) {
    beforeInspector.current = null
    close()
    setHand(false)
    setView(name == null ? 'all' : { section: name })
    const group = graph.sections.find((s) => s.name === name)
    const first =
      group?.nodes.find((n) => n.kind === 'start') ??
      group?.nodes[0] ??
      p.nodes.find((n) => n.kind === 'start')!
    requestAnimationFrame(() => {
      if (!large && !group) fit()
      else showSection(first, name)
    })
  }
  function reveal(id: string) {
    if (overview || section) {
      const target = p.nodes.find((n) => n.id === id)
      if (target) setView({ section: target.stage || '' })
    }
  }
  function inspect(id: string, center = false) {
    if (center) {
      beforeInspector.current = null
      reveal(id)
      setHand(false)
    }
    setAligning(undefined)
    setMenu(undefined)
    setPane('edit')
    select(id)
    setCurrent('')
    if (center) requestAnimationFrame(() => focus(id))
  }
  function review(id: string, history: string[] = []) {
    beforeInspector.current = null
    setAligning(undefined)
    setMenu(undefined)
    reveal(id)
    setPane('review')
    setTrail(history)
    select(id)
    focus(id)
  }
  function openCard(id: string) {
    const bounds = rf.getNode(id)
    if (!bounds || !('kind' in bounds.data.block)) return
    const pt = rf.flowToScreenPosition(bounds.position)
    const overlap = pt.x + width(bounds.data.block.kind) * rf.getZoom() - (window.innerWidth - 355)
    if (overlap > 0 && canvas.current!.clientWidth > 600) {
      const view = rf.getViewport()
      beforeInspector.current ??= view
      void rf.setViewport({ ...view, x: view.x - overlap })
    }
    inspect(id)
  }
  function test() {
    if (p.player && !validate(p).length) {
      setInk({})
      return
    }
    close()
    if (validate(p).length) {
      setPane('check')
      return
    }
    const start = p.nodes.find((n) => n.kind === 'start')!
    setView('all')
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
    const targetIds = new Set(targets)
    const deletions = new Set(
      items.filter((n) => !('kind' in n && n.kind === 'start') && targetIds.has(n.id)).map((n) => n.id),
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
      const end = rf.screenToFlowPosition({
        x: rect.right - 18,
        y: rect.bottom - 85,
      })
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
      stage: section?.name || undefined,
      text: source?.text ?? '',
      color: source?.color ?? 0,
    }
    edit((q) => {
      ;(q.notes ??= []).push(note)
    })
    select(note.id)
    const zoom = rf.getZoom()
    const screen = rf.flowToScreenPosition(position)
    if (
      screen.x < rect.left ||
      screen.x + w * zoom > rect.right ||
      screen.y < rect.top ||
      screen.y + h * zoom > rect.bottom
    )
      void rf.setCenter(position.x + w / 2, position.y + h / 2, {
        zoom,
        duration: 180,
      })
  }
  function connect(port: string, to?: string) {
    edit((q) => {
      const o = destination(q, port)
      if (o) o.to = to
    })
    setMenu(undefined)
  }
  function add(preset: NodePreset, point?: Point, portId?: string, pull = false) {
    if (playing) return
    const zoom = rf.getZoom()
    const r = canvas.current!.getBoundingClientRect()
    const pos =
      point ??
      rf.screenToFlowPosition({
        x: r.left + r.width * 0.44,
        y: r.top + r.height / 2,
      })
    const kind = preset === 'timedChoice' ? 'choice' : preset
    const n = block(
      kind,
      pos.x - width(kind) / 2,
      pos.y - 45,
      kind === 'effect' ? p.variables[0]?.id : undefined,
    )
    if (section?.name) n.stage = section.name
    if (kind === 'condition' && p.variables.length) setNodeCondition(n, defaultRule(p.variables[0]))
    if (p.player && kind === 'story') n.timing = { mode: 'manual' }
    if (preset === 'timedChoice') {
      n.title = labels.timedChoice
      n.timeout = defaultTimeout(n)
    }
    if (kind === 'random') n.ports.forEach((o, i) => (o.label = '分支 ' + (i + 1)))
    edit((q) => {
      if (portId) {
        const from = q.nodes.find(
          (m) => m.ports.some((o) => o.id === portId) || portId === 'new:' + m.id,
        )
        n.stage = from?.stage
        if (p.player && (kind === 'story' || kind === 'choice')) n.visual = from?.visual
      }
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
        if (port.to && n.ports.length)
          n.ports[n.kind === 'loop' || n.kind === 'event' ? n.ports.length - 1 : 0].to = port.to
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
      if (port && !pull && !section) layout(q)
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
        () =>
          void rf.setCenter(n.position.x + 255, n.position.y + 70, {
            zoom: 1,
            duration: 200,
          }),
      )
    } else close()
  }
  function copy(n: Block) {
    const next = structuredClone(n)
    next.id = uid()
    next.title += ' 副本'
    next.position.x += 35
    next.position.y += 155
    for (const port of next.ports) {
      const id = uid()
      if (next.timeout?.portId === port.id) next.timeout.portId = id
      port.id = id
      delete port.to
    }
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
      name = String(data.get('name') ?? '').trim()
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
        const port = n?.ports.find((o) => o.id === conditionPort.current)
        if (port && (n?.kind === 'choice' || n?.kind === 'event')) port.condition = defaultCondition(v)
        if (n?.kind === 'condition' && !n.variable && !n.condition) setNodeCondition(n, defaultRule(v))
        if (n?.kind === 'effect' && !n.variable) n.variable = v.id
      })
    } else if (popup === 'rename' || popup === 'new' || popup === 'copy') {
      const result = projectFromForm(data, popup, p)
      if (!result) return setError('请填写未使用的项目名称')
      if (popup === 'rename')
        edit((q) => {
          q.name = result.name
          q.genre = result.genre
        })
      else change(result.id, result)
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
    edit((q) => {
      if (!section) return layout(q)
      const nodes = q.nodes.filter((n) => (n.stage || '') === section.name)
      const x = Math.min(...nodes.map((n) => n.position.x))
      layout({ ...q, nodes })
      for (const n of nodes) n.position.x += x
    })
    requestAnimationFrame(fit)
  }
  function fitSelected() {
    fitNodes(ids.length ? ids : undefined)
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
    const group = marked.has(n.id) ? marked : undefined
    const { position, guides } =
      snapping && !alt
        ? snapNode(
            n.data.block,
            n.position,
            group ? items.filter((o) => !group.has(o.id)) : items,
            sizes,
            rf.getZoom(),
          )
        : { position: n.position, guides: [] }
    if (!group) return { positions: { [n.id]: position }, guides }
    const positions: Record<string, Point> = {}
    for (const m of items)
      if (group.has(m.id))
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
    if (!aligning || hits.length !== aligning.length || hits.some((n, i) => n.id !== aligning[i]))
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
    {
      title: (grid ? '隐藏' : '显示') + '网格',
      key: 'G',
      run: () => setGrid(!grid),
    },
    {
      title: (minimap ? '隐藏' : '显示') + '缩略图',
      key: 'M',
      run: () => setMinimap(!minimap),
    },
    {
      title: (closed ? '显示' : '收起') + '节点库',
      key: 'B',
      run: () => setClosed(!closed),
    },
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
      {
        title: (snapping ? '关闭' : '开启') + '对齐吸附',
        key: 'S',
        run: toggleSnap,
      },
      { title: '全选节点', key: mod + ' A', run: selectAll },
    )
    if (pickedNote)
      commands.push({
        title: '复制便签',
        key: mod + ' D',
        run: () => addNote(undefined, pickedNote),
      })
    if (picked && picked.kind !== 'start')
      commands.push({
        title: '复制选中节点',
        key: mod + ' D',
        run: () => copy(picked),
      })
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
      if (blocked || ink || e.isComposing) return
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
      if (overview) return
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
        {
          arrowleft: [-1, 0],
          arrowright: [1, 0],
          arrowup: [0, -1],
          arrowdown: [0, 1],
        } as Record<string, number[]>
      )[k]
      if (arrow && ids.length && !hand) {
        e.preventDefault()
        const targets = new Set(ids)
        edit((q) => {
          for (const n of canvasItems(q))
            if (targets.has(n.id)) {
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
  // React Flow publishes each changed handler to every subscriber. Keep the callbacks
  // stable while still reading the latest selection, snap settings and measurements.
  const handlers = {
    close,
    openCard,
    selectNote,
    addNote,
    remove,
    review,
    inspect,
    insert,
    connect,
    dragState,
  }
  const actions = useRef(handlers)
  useLayoutEffect(() => {
    actions.current = handlers
  })
  const startId = useMemo(() => p.nodes.find((n) => n.kind === 'start')?.id, [p.nodes])
  const flowEvents = useMemo(
    () =>
      ({
        onNodeClick(e, n) {
          if (playing || hand) return
          if (e.shiftKey || aligning) {
            const ids = aligning ?? (selected ? [selected] : [])
            actions.current.close()
            setAligning(ids.includes(n.id) ? ids.filter((id) => id !== n.id) : [...ids, n.id])
          } else if (n.type === 'note') actions.current.selectNote(n.id)
          else actions.current.openCard(n.id)
        },
        onEdgeClick(e, edge) {
          if (playing || hand) return
          if (edge.id.startsWith('risk:')) actions.current.inspect(edge.source)
          else actions.current.insert(edge.id, e.clientX, e.clientY)
        },
        onNodesChange(changes) {
          const dims: Sizes = {}
          for (const c of changes) if (c.type === 'dimensions' && c.dimensions) dims[c.id] = c.dimensions
          if (Object.keys(dims).length) measure((s) => ({ ...s, ...dims }))
        },
        onMoveStart(event) {
          if (event) beforeInspector.current = null
        },
        onNodeDrag(e, n) {
          beforeInspector.current = null
          const result = actions.current.dragState(n, e.altKey)
          move(result.positions)
          setGuides(result.guides)
        },
        onNodeDragStop(e, n) {
          move({})
          setGuides([])
          const original = n.data.block.position
          if (n.position.x === original.x && n.position.y === original.y) return
          const { positions } = actions.current.dragState(n, e.altKey)
          edit((q) => {
            for (const m of canvasItems(q)) if (positions[m.id]) m.position = positions[m.id]
          })
        },
        onConnectEnd(event, state) {
          const from = state.fromHandle
          if (state.isValid || from?.type !== 'source' || !from.id || playing || hand) return
          const { clientX: x, clientY: y } = 'changedTouches' in event ? event.changedTouches[0] : event
          const el = document.elementFromPoint(x, y)
          if (!el?.closest('.react-flow__pane') || el.closest('.react-flow__node,.react-flow__panel'))
            return
          actions.current.insert(from.id, x, y, rf.screenToFlowPosition({ x, y }))
        },
        onConnect(c) {
          if (c.sourceHandle && c.source !== c.target) actions.current.connect(c.sourceHandle, c.target)
        },
        isValidConnection: (c) => c.source !== c.target && c.target !== startId,
      }) satisfies ReactFlowProps<CanvasNode>,
    [playing, hand, aligning, selected, edit, rf, startId],
  )
  const incoming = useMemo(() => incomingRoutes(p.nodes), [p.nodes])
  const baseNodes = useMemo<CanvasNode[]>(() => {
    if (overview) return []
    const cards: CardNode[] = localNodes.map((n) => ({
      id: n.id,
      type: 'card',
      initialWidth: large ? width(n.kind) : undefined,
      initialHeight: large ? height(n) : undefined,
      handles: large ? initialHandles(n) : undefined,
      position: n.position,
      selected: n.id === selected,
      data: {
        block: n,
        incoming: incoming.get(n.id),
        review: canReview && !playing ? () => actions.current.review(n.id) : undefined,
        folded: links.get(n.id)?.folded,
        marked: marked.has(n.id),
        quick:
          playing || hand
            ? undefined
            : (port, screen) => {
                const point = rf.screenToFlowPosition(screen)
                actions.current.insert(port, screen.x, screen.y, { x: point.x + 75, y: point.y })
              },
        variables: p.variables,
        problem: problems.has(n.id),
        running: n.id === current,
        more: () => {
          if (!playing) actions.current.openCard(n.id)
        },
      },
    }))
    const notes: NoteNode[] = localNotes.map((note) => ({
      id: note.id,
      type: 'note',
      position: note.position,
      initialWidth: note.width,
      initialHeight: note.height,
      selected: note.id === selected,
      connectable: false,
      dragHandle: '.note-header',
      data: {
        block: note,
        marked: marked.has(note.id),
        autoFocus: note.id === selected,
        readOnly: playing || hand,
        focus: () => actions.current.selectNote(note.id),
        copy: () => actions.current.addNote(undefined, note),
        remove: () => actions.current.remove([note.id]),
      },
    }))
    return [...cards, ...notes]
  }, [
    overview,
    localNodes,
    localNotes,
    large,
    selected,
    incoming,
    canReview,
    playing,
    links,
    marked,
    hand,
    rf,
    p.variables,
    problems,
    current,
  ])
  const measuredNodes = useMemo(
    () =>
      baseNodes.map((n) => {
        const measured = sizes[n.id]
        return measured ? { ...n, measured, handles: undefined } : n
      }),
    [baseNodes, sizes],
  )
  const nodes = useMemo(() => {
    if (!Object.keys(moving).length) return measuredNodes
    return measuredNodes.map((n) => (moving[n.id] ? { ...n, position: moving[n.id] } : n))
  }, [measuredNodes, moving])
  const edges = useMemo<Edge[]>(
    () =>
      overview
        ? []
        : drawn.map(({ from: n, port: o }) => ({
            id: o.id,
            type: 'link',
            source: n.id,
            sourceHandle: o.id,
            style: o.id.startsWith('risk:') ? { stroke: '#d96a7c', strokeDasharray: '6 5' } : undefined,
            target: o.to!,
            data: {
              hint: localNodes.length === 2,
              click: () => {
                const el = document.querySelector('[data-edge="' + o.id + '"]')!.getBoundingClientRect()
                actions.current.insert(o.id, el.left + 10, el.bottom)
              },
            },
          })),
    [overview, drawn, localNodes.length],
  )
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
        <button
          className="asset-button"
          title="素材库"
          aria-label="素材库"
          onClick={() => manage('assets')}
        >
          <BookImage size={16} />
          <span>素材库</span>
        </button>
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
          title="校验"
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
          {playing ? '结束测试' : p.player ? '水墨试玩' : '运行测试'}
        </button>
      </header>
      <div className="work">
        {!overview && !closed && (
          <NodeLibrary
            p={p}
            playing={playing}
            search={search}
            add={add}
            collapse={() => setClosed(true)}
            variable={(id) => modal('var', id)}
            help={() => modal('help')}
          />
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
            if (overview) return
            if (e.dataTransfer.getData(dragType) === 'note') {
              addNote(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
              return
            }
            const k = e.dataTransfer.getData(dragType) as NodePreset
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
          {!overview && areas.length > 0 && <StageRegions areas={areas} />}
          <ReactFlow<CanvasNode>
            key={p.id}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={minZoom}
            maxZoom={2}
            fitView={!large && !overview}
            onlyRenderVisibleElements={large}
            fitViewOptions={fitOptions}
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
            connectOnClick={false}
            connectionRadius={24}
            {...flowEvents}
          >
            {grid && <Background color="var(--grid-dot,#d4dae5)" gap={20} size={1.05} />}
            {!overview && !pane && minimap && (
              <MiniMap
                position="bottom-right"
                zoomable
                pannable
                maskColor="var(--map-mask,rgba(228,233,242,.55))"
                nodeColor={mapColor}
                nodeBorderRadius={3}
              />
            )}
          </ReactFlow>
          {overview && (
            <SectionMap
              graph={graph}
              ink={!!p.player}
              enter={navigate}
              inspect={(id) => inspect(id, true)}
            />
          )}
          {!overview && areas.length > 0 && (
            <StageLabels
              areas={areas}
              playing={playing}
              edit={setStage}
              select={(ids) => {
                chooseMode(false)
                setAligning(ids)
              }}
            />
          )}
          {stage !== undefined && (
            <StageEditor stage={stage} nodes={p.nodes} ids={ids} close={() => setStage(undefined)} />
          )}
          {box && <div className="selection-box" style={box} />}
          {guides.length > 0 && <SnapGuides guides={guides} />}
          <div className="canvas-title">
            {!overview && closed && (
              <Icon title="展开侧栏" onClick={() => setClosed(false)}>
                <PanelLeftOpen />
              </Icon>
            )}
            {grouped && !playing ? (
              <button
                className="secondary map-nav"
                aria-label={overview ? '展开全部' : '分区总览'}
                title={overview ? '展开全部' : '分区总览'}
                onClick={() => {
                  if (overview) navigate()
                  else {
                    beforeInspector.current = null
                    close()
                    setView('map')
                  }
                }}
              >
                <PanelsTopLeft size={15} />
                {overview ? '展开全部' : '分区总览'}
              </button>
            ) : (
              <Workflow size={17} />
            )}
            <strong className="scope-title">
              {overview ? '分区总览' : section ? section.name || '未分区' : '主流程'}
            </strong>
            <span>
              {overview && graph.sections.length + ' 个分区 · '}
              {localNodes.length} 个节点
            </span>
            {canReview && !playing && (
              <div className="jump-node">
                <Select
                  label="节点与对白"
                  placeholder="节点与对白"
                  search="搜节点、分区、人物或对白"
                  options={nodeOptions}
                  change={(id) => inspect(id, true)}
                />
              </div>
            )}
            {grouped && !playing && (
              <div className="jump-section">
                <Select
                  label="跳转分区"
                  placeholder="跳转分区"
                  search="搜索分区"
                  options={graph.sections.map((a) => ({
                    value: a.name,
                    label: a.name || '未分区',
                    hint: a.nodes.length + ' 个节点',
                  }))}
                  change={navigate}
                />
              </div>
            )}
            {!overview && canReview && (
              <div className="wire-mode">
                <Select
                  label="连线显示"
                  value={wires}
                  options={[
                    { value: 'local', label: '精简连线', title: '只画同分区内邻近的前向连线' },
                    { value: 'all', label: '全部连线', title: '展开每条连线，可在线上插入节点' },
                    {
                      value: 'none',
                      label: '隐藏连线',
                      title: '仅看节点，点击节点上的路径图标查看来路和去向',
                    },
                  ]}
                  change={(value) => setWires(value as WireMode)}
                />
              </div>
            )}
          </div>
          {!overview && (
            <CanvasTools
              aligning={aligning}
              sizes={sizes}
              close={close}
              playing={playing}
              hand={hand}
              chooseMode={chooseMode}
              addNote={addNote}
              createStage={() => setStage('')}
              fit={fit}
              toggleAlign={toggleAlign}
              arrange={arrange}
              commands={() => modal('commands')}
            />
          )}
          {pane === 'review' && picked && (
            <Panel key={picked.id} title="路径评审" close={close}>
              <RouteReview
                project={p}
                node={picked}
                links={links.get(picked.id)!}
                follow={(id) => review(id, [...trail, picked.id])}
                back={trail.length ? () => review(trail.at(-1)!, trail.slice(0, -1)) : undefined}
                edit={() => inspect(picked.id)}
              />
            </Panel>
          )}
          {pane === 'edit' && picked && (
            <Panel title="节点配置" close={close}>
              {p.player && ['choice', 'story', 'end'].includes(picked.kind) && (
                <button
                  className="secondary"
                  title="以初始属性进入此节点"
                  onClick={() => setInk({ start: picked.id })}
                >
                  <Play size={14} />
                  从此处试玩
                </button>
              )}
              <Inspector
                key={picked.id}
                p={p}
                n={picked}
                incoming={incoming.get(picked.id)}
                addSide={(port) => {
                  let id: string | undefined
                  edit((q) => {
                    id = addSideStory(q, picked.id, port)
                  })
                  if (id) inspect(id, true)
                }}
                remove={() => remove([selected])}
                copy={() => copy(picked)}
                variable={(portId) => modal('var', '', portId)}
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
                blocked={blocked || !!popup || projectMenu}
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
      {ink && <InkPreview project={p} start={ink.start} close={() => setInk(undefined)} />}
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
              <EditorGuide
                createDemo={() => {
                  const copy = demo(true)
                  copy.name = freeName(projects, copy.name)
                  change(copy.id, copy)
                }}
              />
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  submit(e.currentTarget)
                }}
              >
                {popup === 'var' ? (
                  <>
                    <label>
                      变量名称
                      <input
                        autoFocus
                        required
                        maxLength={32}
                        name="name"
                        placeholder="例如 灵力"
                        defaultValue={variable?.name}
                      />
                    </label>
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
                  </>
                ) : (
                  <ProjectFields project={popup === 'new' ? undefined : p} copy={popup === 'copy'} />
                )}
                {error && <p role="alert">{error}</p>}
                <div className="row actions">
                  {variable && popup === 'var' && (
                    <button
                      type="button"
                      className="icon danger"
                      title="删除变量"
                      onClick={() => {
                        if (p.nodes.some((n) => usesVariable(n, variable.id))) {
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
