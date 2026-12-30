import { useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  ScrollText,
  UserRound,
  BookImage,
  ChevronRight,
  ChevronLeft,
  X,
  DoorOpen,
  Menu,
  Feather,
  RotateCcw,
  Share2,
  ImageDown,
  History,
  MapPin,
} from 'lucide-react'
import { honors, retire } from './game.ts'
import {
  type Life,
  affinityOf,
  elements,
  endings,
  level,
  origins,
  places,
  power,
  roots,
  route,
  stats,
  talents,
  techniques,
  threshold,
} from './world.ts'
import { type Project, type Block } from '../domain/graph.ts'
import {
  begin,
  choices,
  current,
  endingNode,
  locationOf,
  proceed,
  readLines,
  type InkRun,
  type InkOption,
} from './ink.ts'
import { duration, readingTimer } from '../player/playback.ts'
import { inkProject, upgradeLessons } from './inkProject.ts'
import './style.css'
import './novel.css'
import { lookup, poseOf, type Role } from './atlas.ts'
import { Sprite } from './Sprite.tsx'
import { Album } from './Album.tsx'

declare global {
  interface Window {
    wenxianArt?: Record<string, string>
    wenxianProject?: Project
    inkPreview?: boolean
    inkStart?: string
  }
}
const p = window.wenxianProject ?? inkProject()
const preview = !!window.inkPreview
const art = (name: string) => window.wenxianArt?.[name] ?? './wenxian/' + name + '.webp'
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const version = JSON.stringify(p)
const key = 'wenxian.v02.' + p.id
type Save = { run: InkRun; since: number; elapsed: number }
type Panel = '人物图鉴' | '人物志' | '修行录' | '修行指南' | '结束此生' | '菜单' | '对白回顾'
function read(): Save | undefined {
  if (preview) return
  try {
    const save = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!save?.run) return
    const run: InkRun = save.run
    const node = current(p, run)
    if (save.version !== version) {
      // Preserve saves when an update only changes dialogue, including additional lines.
      const before: Project = JSON.parse(save.version)
      upgradeLessons(before, p)
      const old = current(before, run)
      const compatible = (project: Project) =>
        JSON.stringify({ ...project, nodes: project.nodes.map(({ text, ...n }) => n) })
      if (compatible(before) !== compatible(p)) return
      if (!run.result && old.text !== node.text) {
        const oldLines = readLines(old, run.life)
        const next = readLines(node, run.life)
        const match = next.findIndex((line) => line.text === oldLines[run.page]?.text)
        run.page = run.page === oldLines.length ? next.length : Math.max(0, match)
      }
    }
    return save
  } catch {
    /* Storage may be unavailable on file URLs. */
  }
}
function persist(save: Save) {
  if (preview) return
  try {
    localStorage.setItem(key, JSON.stringify({ ...save, version }))
  } catch {
    /* Private browsing. */
  }
}
function fresh(): Save {
  const seed =
    Number(new URL(location.href).searchParams.get('seed')) || Math.floor(Math.random() * 999999) + 1
  return { run: begin(p, seed, window.inkStart), since: Date.now(), elapsed: 0 }
}
function Line({ children }: { children: ReactNode }) {
  return (
    <div className="filigree">
      <i />
      {children}
      <i />
    </div>
  )
}
function Affinity({ s }: { s: Life }) {
  return (
    <div className="affinity">
      {s.affinity.map((value, i) => (
        <span key={i} className={value ? '' : 'muted'}>
          <b>{elements[i]}</b>
          {value}
        </span>
      ))}
    </div>
  )
}
function Logbook({ s }: { s: Life }) {
  return (
    <>
      {!s.turn && <p>石盘尚未亮起，这一世的故事正等你落笔。</p>}
      {s.log
        .slice()
        .reverse()
        .map((row, i) => (
          <article key={i}>
            <small>
              {row.age} 岁 · 第 {s.turn - i} 回
            </small>
            <h3>
              {row.title} · {row.choice}
            </h3>
            <p>{row.result}</p>
            <small>{row.diff.join('　')}</small>
          </article>
        ))}
    </>
  )
}
function Profile({ s }: { s: Life }) {
  const v = s.v
  return (
    <>
      <Line>
        {route(s)} · {level(s)}
      </Line>
      <h3>{origins[s.origin][0]}</h3>
      <p>
        修为 {v.qi} / {threshold(s)}　·　战力 {power(s)}
      </p>
      {s.turn ? (
        <>
          <p>
            {roots[s.root].name} · {roots[s.root].trait}
            <br />
            {talents[s.talent].name} · {talents[s.talent].trait}
          </p>
          <Affinity s={s} />
        </>
      ) : (
        <p>村口测灵后，方知灵根与天赋。</p>
      )}
      <div className="attributes">
        {(
          [
            'hp',
            'maxHp',
            'qi',
            'coin',
            'age',
            'life',
            'wisdom',
            'luck',
            'body',
            'fame',
            'merit',
            'gear',
            'swift',
            'heal',
            'pill',
            'prep',
            'curse',
            'record',
          ] as const
        ).map((k) => (
          <span key={k}>
            {stats[k]} <b>{v[k]}</b>
          </span>
        ))}
      </div>
      {v.art > 0 && (
        <p>
          本命功法 · {techniques[affinityOf(s)]} {v.art} 重
        </p>
      )}
      {v.bond > 0 && <p>灵兽 · 白霜相随，战力与渡劫胜算提高。</p>}
      {v.sect > 0 && (
        <p>
          再行 {3 - (s.wages % 3)} 轮领取俸禄。
          {
            [
              '',
              '炼气中期且贡献满 15 可考入外门。',
              '筑基、贡献满 40 并参加大比可入内门。',
              '师恩满 2、悟性达 68 或天灵根可争亲传。',
              '金丹以上且贡献满 100 可任长老。',
              '你可主持山门选徒。',
            ][v.rank]
          }
        </p>
      )}
      {honors(s).threads.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <small>
        命数 {s.seed} · 第 {s.turn} 回
      </small>
    </>
  )
}
function Guide() {
  return (
    <>
      <h3>测灵入世</h3>
      <p>
        凡人十六岁离乡。灵根影响修行快慢与奇遇，五行亲和决定哪些宗门愿意收下你的名帖。落选可再投一家，也可独自修行。
      </p>
      <h3>积气破境</h3>
      <p>
        修为每满三分之一，迈入下一小阶段。圆满后，下一场机缘可能就是破境。破境丹、根基与气血都会影响胜算。若想入天门，须在此生落幕前渡过雷劫。
      </p>
      <h3>有舍有得</h3>
      <p>
        外出历练有机会开启两段奇缘。宗门每三轮发一次俸禄，散修可接悬赏。灵石只在本局使用，宝匣每开一次占一轮。气血归零、寿尽或主动归隐，都会结算此生。
      </p>
      <h3>一世一卷</h3>
      <p>
        轻触画面补全台词，再按一次推进。空格和回车也可翻页。正式游玩自动续存，编辑器内的试玩独立进行。可在「修行录」回顾每一次选择，结局可截图留存。
      </p>
    </>
  )
}
function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button aria-label="关闭" className="circle" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function EndingCard({
  s,
  node,
  again,
  history,
  elapsed,
}: {
  s: Life
  node?: Block
  again: () => void
  history: () => void
  elapsed: number
}) {
  const { title, badges, threads } = honors(s)

  const [heading, quote] = node
    ? [node.title, node.text]
    : s.end === 'legacy' && s.peak < 3
      ? ['归乡传道', '你收起行囊，把一路的见闻说给村里的孩子听。']
      : endings[s.end!]
  const [tip, setTip] = useState('')
  const rows = [
    ['初始灵根', s.turn ? roots[s.root].name : '尚未测灵'],
    ['最高境界', s.peak === 7 ? '飞升' : level(s)],
    ['修行岁月', s.v.age - 16 + ' 年'],
    ['修行路线', route(s)],
    ['最强战绩', s.best ? '击败' + s.best : '未曾胜敌'],
  ]
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: '凡人问仙',
          text: ['《凡人问仙》' + title + ' · ' + heading, ...rows.map((r) => r.join(' ')), quote].join(
            '\n',
          ),
        })
        return
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return
      }
    }
    setTip('截取此页，即可留存你的问仙录。')
  }
  const canShare = typeof navigator.share === 'function'
  return (
    <div className={'end ' + (s.end === 'ascended' ? 'gold' : '')}>
      <section className="score">
        <Line>凡 人 问 仙</Line>
        <h1>{title}</h1>
        <h3>{heading}</h3>
        <p>{quote}</p>
        <div className="records">
          {rows.map(([a, b]) => (
            <div key={a}>
              <span>{a}</span>
              <strong>{b}</strong>
            </div>
          ))}
        </div>
        {!!threads.length && <div className="threads">{threads.join('　')}</div>}
        {!!badges.length && (
          <div className="badges">
            {badges.map((b) => (
              <span key={b}>{b}</span>
            ))}
          </div>
        )}
        <small>
          命数 {s.seed}　·　{s.turn} 回　·　{Math.floor(elapsed / 60000)} 分{' '}
          {Math.floor(elapsed / 1000) % 60} 秒
        </small>
      </section>
      <div className="end-controls">
        <button className="main" onClick={again}>
          <RotateCcw />
          再修一世
        </button>
        <button onClick={share}>
          {canShare ? <Share2 /> : <ImageDown />}
          {canShare ? '分享战绩' : '截图留念'}
        </button>
        <button onClick={history}>
          <ScrollText />
          修行录
        </button>
      </div>
      {tip && (
        <div role="status" className="tip">
          {tip}
        </div>
      )}
    </div>
  )
}

const portraits = new Map<string, Role>()
for (const n of p.nodes) {
  const image = n.media?.portrait,
    name = n.media?.character
  if (image && name && window.wenxianArt?.[image])
    portraits.set(n.id, { name, role: '', bio: '', poses: [{ sheet: image, cell: 0, label: '立绘' }] })
}
function background(n: Block) {
  const key = n.media?.background
  return key && window.wenxianArt?.[key] ? key : 'bg-' + locationOf(n)
}
function activeFigure(r: InkRun) {
  if (r.final) return
  const n = current(p, r)
  const lines = readLines(n, r.life, r.result?.text)
  const now = lines[r.page]
  const portrait = portraits.get(n.id)
  const find = (name?: string) => (portrait && name === portrait.name ? portrait : lookup(name))
  const visible = find(now?.speaker)
  if (visible) return { role: visible, pose: poseOf(visible, now.pose), speaking: true }
  if (now && now.speaker !== '我' && !r.result) return
  const last = [...(r.result ? readLines(n, r.life) : []), ...lines.slice(0, r.page)]
    .reverse()
    .find((b) => find(b.speaker))
  const role = find(last?.speaker)
  if (role) return { role, pose: poseOf(role, last?.pose), speaking: false }
}
function Actors({ figure }: { figure: ReturnType<typeof activeFigure> }) {
  const [previous, setPrevious] = useState(figure)
  const pose = figure?.pose
  useEffect(() => {
    const timer = setTimeout(() => setPrevious(figure), 240)
    return () => clearTimeout(timer)
  }, [pose])
  return (
    <div className="actor-space" aria-hidden>
      {previous && previous.pose !== pose && (
        <div className="actor leaving" key={previous.role.name + previous.pose.label}>
          <Sprite pose={previous.pose} name={previous.role.name} src={art(previous.pose.sheet)} />
        </div>
      )}
      {figure && (
        <div
          className={'actor ' + (figure.speaking ? 'speaking' : 'listening')}
          key={figure.role.name + figure.pose.label}
        >
          <Sprite pose={figure.pose} name={figure.role.name} src={art(figure.pose.sheet)} />
        </div>
      )}
    </div>
  )
}
function Scene({ r }: { r: InkRun }) {
  const n = current(p, r)
  const place = locationOf(n)
  return (
    <div className="scene" aria-hidden>
      <img key={background(n)} className="scenery" alt="" src={art(background(n))} />
      <div className="haze" />
      {['village', 'garden', 'bamboo', 'path'].includes(place) && (
        <div className="scene-petals">
          {Array.from({ length: 7 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 96) + '%',
                animationDelay: -i * 4.1 + 's',
                animationDuration: 12 + i * 1.3 + 's',
              }}
            />
          ))}
        </div>
      )}
      {r.result?.diff.some((d) => d.startsWith('突破')) && <i className="radiance" />}
      {place === 'thunder' && <i key={n.id} className="lightning" />}
    </div>
  )
}

function Responses({ options, select }: { options: InkOption[]; select: (id: string) => void }) {
  const schools = options.filter((o) => o.rule?.exam)
  const [index, turn] = useState(
    Math.max(
      0,
      schools.findIndex((o) => !o.locked),
    ),
  )
  const entries = schools.length ? [schools[index], ...options.filter((o) => !o.rule?.exam)] : options
  return (
    <div className="responses">
      {schools.length > 1 && (
        <div className="school-switch">
          <button
            aria-label="上一座山门"
            onClick={() => turn((index + schools.length - 1) % schools.length)}
          >
            <ChevronLeft />
          </button>
          <span>
            {schools[index].label}　{index + 1} / {schools.length}
          </span>
          <button aria-label="下一座山门" onClick={() => turn((index + 1) % schools.length)}>
            <ChevronRight />
          </button>
        </div>
      )}
      {entries.map(({ id, label, rule, locked }) => (
        <button data-port={id} key={id} disabled={!!locked} onClick={() => select(id)}>
          <i />
          <strong>
            {rule?.exam ? '投帖 · ' : ''}
            {label}
          </strong>
          <small>
            {locked ??
              [rule?.hint, rule?.chance != null ? rule.chance + '%' : ''].filter(Boolean).join(' · ')}
          </small>
          <ChevronRight />
        </button>
      ))}
      {!entries.some((o) => !o.locked) && !schools.length && (
        <p role="alert">当前没有可用回应。请检查选项条件，或从菜单结束此生。</p>
      )}
    </div>
  )
}
function Dialogue({
  r,
  onAdvance,
  pause,
}: {
  r: InkRun
  onAdvance: (id?: string) => void
  pause: boolean
}) {
  const n = current(p, r),
    lines = readLines(n, r.life, r.result?.text)
  const beat = lines[r.page]
  const choosing = !beat && n.kind === 'choice' && !r.result
  const text = beat?.text ?? ''
  const [count, reveal] = useState(reduce ? text.length : 0)
  const complete = count >= text.length
  const respond = n.kind === 'choice' && !r.result && r.page === lines.length - 1
  const chips = r.result?.diff ?? []
  const timer = useRef<ReturnType<typeof readingTimer> | null>(null)
  const [seconds, setSeconds] = useState(0)
  const options = choosing ? choices(p, r) : []
  useEffect(() => {
    const active = (timer.current ??= readingTimer())
    const available = options.filter((o) => !o.locked)
    const fallback = available.find((o) => o.id === n.timeout?.portId) ?? available[0]
    const timeout = choosing && fallback ? (n.timeout?.seconds ?? 0) : complete ? duration(n, text) : 0
    if (!timeout) return
    setSeconds(
      active.update(
        n.id,
        timeout,
        pause,
        () => onAdvance(choosing ? fallback?.id : undefined),
        setSeconds,
      ),
    )
  })
  useEffect(() => () => timer.current?.clear(), [])
  function next() {
    if (pause || choosing) return
    if (!complete) reveal(text.length)
    else onAdvance()
  }
  useEffect(() => {
    if (pause || complete) return
    const t = setTimeout(
      () => reveal(count + 1),
      /[。？！……]/.test(text[count - 1]) ? 168 : /[，、]/.test(text[count - 1]) ? 92 : 32,
    )
    return () => clearTimeout(t)
  }, [count, pause, complete, text])
  useEffect(() => {
    if (pause || choosing) return
    const keyDown = (e: KeyboardEvent) => {
      if (
        ![' ', 'Enter', 'ArrowRight'].includes(e.key) ||
        (e.target instanceof HTMLButtonElement && e.target.className !== 'advance')
      )
        return
      e.preventDefault()
      if (!e.repeat) next()
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  })
  return (
    <>
      {!choosing && (
        <button
          className="advance"
          aria-label={complete ? (respond ? '选择回应' : '继续') : '显示整句'}
          onClick={next}
        />
      )}
      <section className={'dialogue ' + (choosing ? 'choice-panel' : '')}>
        <div className={'nameplate ' + (beat?.speaker === '我' ? 'self' : '')}>
          {choosing ? '我的回应' : (beat?.speaker ?? '旁白')}
          {seconds > 0 ? ' · ' + seconds + '秒' : ''}
        </div>
        {choosing ? (
          <Responses options={options} select={onAdvance} />
        ) : (
          <>
            <p aria-live="polite" aria-label={text}>
              <span aria-hidden>
                {text.slice(0, count)}
                <span style={{ visibility: 'hidden' }}>{text.slice(count)}</span>
              </span>
            </p>
            <div className="dialogue-foot">
              <small>{chips.find((x) => x.startsWith('突破')) ?? chips.slice(0, 2).join('　')}</small>
              <span>
                {complete ? (respond ? '回应' : '继续') : '显示整句'}
                <i />
              </span>
            </div>
          </>
        )}
      </section>
    </>
  )
}
function Journal({ r }: { r: InkRun }) {
  const n = current(p, r)
  const beat = !r.final && readLines(n, r.life, r.result?.text)[r.page]
  return (
    <div className="journal">
      {[...(beat ? [beat] : []), ...r.transcript.slice().reverse()].map((b, i) => (
        <article key={i}>
          <b>{b.speaker}</b>
          <p>{b.text}</p>
        </article>
      ))}
    </div>
  )
}
function App() {
  const [save, setSave] = useState<Save | undefined>(() => (preview ? fresh() : read()))
  const [show, setShow] = useState(preview)
  const [panel, setPanel] = useState<Panel>()
  const [transition, change] = useState<{ to: Save; first?: boolean }>()
  const [error, fail] = useState('')
  const [tick, bump] = useState(0)
  const r = save?.run,
    s = r?.life
  const n = r ? current(p, r) : undefined
  const figure = r && activeFigure(r)
  const [known, remember] = useState<string[]>(() => {
    if (preview) return []
    try {
      const names: unknown = JSON.parse(localStorage.getItem(key + '.album') ?? '[]')
      return Array.isArray(names) ? names.filter((name) => lookup(name)) : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    if (!r) return
    const names = new Set(known)
    for (const line of r.transcript) if (lookup(line.speaker)) names.add(line.speaker)
    if (figure && lookup(figure.role.name)) names.add(figure.role.name)
    if (names.size === known.length) return
    remember([...names])
    if (!preview)
      try {
        localStorage.setItem(key + '.album', JSON.stringify([...names]))
      } catch {
        /* Session only. */
      }
  }, [r, figure?.role, known])
  const dest = transition && current(p, transition.to.run)
  function update(next: Save) {
    setSave(next)
    persist(next)
    bump((i) => i + 1)
  }
  function enter(next: Save, first = false) {
    const target = current(p, next.run)
    if (!reduce && (first || !n || background(n) !== background(target) || !!next.run.final)) {
      change({ to: next, first })
    } else update(next)
  }
  useEffect(() => {
    if (!transition || !dest) return
    let alive = true
    const img = new Image()
    img.src = art(background(dest))
    const load = img.decode().catch(() => {})
    const next = transition.to
    const apply = () => {
      if (alive) {
        alive = false
        update(next)
      }
    }
    const midway = setTimeout(() => {
      void load.then(apply)
    }, 335)
    const end = setTimeout(() => {
      apply()
      change(undefined)
    }, 1210)
    function skip(e: KeyboardEvent) {
      if ([' ', 'Enter', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        apply()
        change(undefined)
      }
    }
    window.addEventListener('keydown', skip)
    return () => {
      alive = false
      clearTimeout(midway)
      clearTimeout(end)
      window.removeEventListener('keydown', skip)
    }
  }, [transition, dest])
  function start() {
    const next = fresh()
    fail('')
    setShow(true)
    setPanel(undefined)
    enter(next, true)
  }
  useEffect(() => {
    if (!preview) return
    function message(e: MessageEvent) {
      if (e.source === parent && e.data === 'branchkit:restart') start()
    }
    window.addEventListener('message', message)
    return () => window.removeEventListener('message', message)
  })
  useEffect(() => {
    if (!preview) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !panel) {
        e.preventDefault()
        parent.postMessage('branchkit:close-ink', '*')
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [panel])
  function resume() {
    if (save) update({ ...save, since: Date.now() })
    setShow(true)
  }
  function advance(id?: string) {
    if (!save || transition || error) return
    const next = structuredClone(save)
    try {
      proceed(p, next.run, id)
      next.elapsed += Date.now() - next.since
      next.since = Date.now()
      enter(next)
    } catch (e) {
      fail((e as Error).message)
    }
  }
  const guide = (
    <button onClick={() => setPanel('修行指南')}>
      <BookOpen />
      修行指南
    </button>
  )
  const modal = panel && (
    <Sheet key={panel} title={panel} close={() => setPanel(undefined)}>
      {panel === '修行指南' && <Guide />}
      {panel === '人物图鉴' && <Album known={known} art={art} />}
      {s && r && (
        <>
          {panel === '修行录' && <Logbook s={s} />}
          {panel === '人物志' && <Profile s={s} />}
          {panel === '对白回顾' && <Journal r={r} />}
          {panel === '菜单' && (
            <div className="menu-list">
              <Line>
                {level(s)} · {s.v.age} 岁
              </Line>
              <p>
                气血 {s.v.hp} / {s.v.maxHp}　修为 {s.v.qi} / {threshold(s)}　灵石 {s.v.coin}
              </p>
              <button onClick={() => setPanel('人物志')}>
                <UserRound />
                人物志
              </button>
              <button onClick={() => setPanel('人物图鉴')}>
                <BookImage />
                人物图鉴
              </button>
              <button onClick={() => setPanel('修行录')}>
                <ScrollText />
                修行录
              </button>
              {guide}
              <button onClick={() => setPanel('结束此生')}>
                <DoorOpen />
                结束此生
              </button>
              {!preview && (
                <button
                  onClick={() => {
                    setPanel(undefined)
                    setShow(false)
                  }}
                >
                  返回封面
                </button>
              )}
            </div>
          )}
          {panel === '结束此生' && (
            <>
              <p>此去便是人间。现在归隐，将按当前境界结算这一世。</p>
              <div className="confirm">
                <button onClick={() => setPanel(undefined)}>继续修行</button>
                <button
                  className="main"
                  onClick={() => {
                    const next = structuredClone(save!)
                    retire(next.run.life)
                    delete next.run.result
                    next.run.final = endingNode(p, next.run.life)?.id ?? next.run.step.id
                    next.run.step.id = next.run.final
                    if (show) next.elapsed += Date.now() - next.since
                    fail('')
                    update(next)
                    setShow(true)
                    setPanel(undefined)
                  }}
                >
                  确认归隐
                </button>
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  )
  if (!show) {
    const pending = r && !r.final
    return (
      <main className="cover" style={{ backgroundImage: 'url(' + art('cover') + ')' }}>
        <h1>
          <img src={art('logo')} alt="凡人问仙" />
        </h1>
        <Line>一念入道　 一世问仙</Line>
        <div className="leaves" aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 97) + '%',
                animationDelay: -i * 3.7 + 's',
                animationDuration: 10 + i + 's',
              }}
            />
          ))}
        </div>
        <div className="opening">
          <button className="main enter" onClick={pending ? resume : start}>
            <i />
            {pending ? '续写此生' : '踏入仙途'}
            <i />
          </button>
          <div className="foot">
            {guide}
            {known.length > 0 && (
              <button onClick={() => setPanel('人物图鉴')}>
                <BookImage />
                人物图鉴
              </button>
            )}
            {s && (
              <button onClick={pending ? () => setPanel('结束此生') : resume}>
                <ScrollText />
                {pending ? '结算此生' : '上世战绩'}
              </button>
            )}
          </div>
        </div>
        {modal}
      </main>
    )
  }
  return (
    <main className={'novel ' + (r?.final ? 'finished' : '')}>
      {r && s && n && save && (
        <>
          <Scene r={r} />
          {r.final ? (
            <EndingCard
              s={s}
              node={n.kind === 'end' ? n : undefined}
              again={start}
              history={() => setPanel('修行录')}
              elapsed={save.elapsed}
            />
          ) : (
            <>
              <div className="scene-heading">
                <div key={n.id} className="mission">
                  <h2>
                    <MapPin />
                    {places[locationOf(n)]}
                    <i />
                    {n.title}
                  </h2>
                  {n.objective && (
                    <div>
                      <Feather />
                      {n.objective}
                    </div>
                  )}
                </div>
                <div className="tools">
                  <button title="对白回顾" aria-label="对白回顾" onClick={() => setPanel('对白回顾')}>
                    <History />
                  </button>
                  <button title="菜单" aria-label="菜单" onClick={() => setPanel('菜单')}>
                    <Menu />
                  </button>
                </div>
              </div>
              <Actors figure={figure} />
              {error ? (
                <div className="problem" role="alert">
                  {error}
                  <button onClick={start}>重新开始</button>
                </div>
              ) : (
                <Dialogue key={tick} r={r} onAdvance={advance} pause={!!panel || !!transition} />
              )}
            </>
          )}
        </>
      )}
      {transition && dest && (
        <button
          className="curtain"
          aria-label="跳过转场"
          onClick={() => {
            if (save !== transition.to) update(transition.to)
            change(undefined)
          }}
        >
          <span>{transition.first ? dest.stage : dest.title}</span>
          <Line>{places[locationOf(dest)]}</Line>
          <small>{dest.objective}</small>
        </button>
      )}
      {modal}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
