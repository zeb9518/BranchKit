import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookImage, X } from 'lucide-react'
import { available, useCatalog } from '../assets/catalog'
import { useStudio } from '../workspace/store'
import { useModal } from '../shared/useModal'
import type { Block } from '../domain/graph'
import { places } from '../wenxian/world'
import { direction, lookup, parseCue, poseOf, roster, type Role } from '../wenxian/atlas'
import { Sprite } from '../wenxian/Sprite'
import './ink-field.css'

function Picker({
  close,
  line,
  initial,
  choose,
  background,
  scene,
}: {
  close: () => void
  line: number
  initial?: Role
  choose: (name: string, pose?: string) => void
  background: string
  scene?: (value: string) => void
}) {
  const { dialog } = useModal(close)
  const [role, focus] = useState(initial ?? roster[0])
  const [landscape, show] = useState(false)
  return createPortal(
    <dialog
      className="ink-picker"
      ref={dialog}
      aria-label="素材图集"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <header>
          <button aria-pressed={!landscape} onClick={() => show(false)}>
            人物图集
          </button>
          {scene && (
            <button aria-pressed={landscape} onClick={() => show(true)}>
              场景图集
            </button>
          )}
          <button aria-label="关闭图集" className="icon" onClick={close}>
            <X size={17} />
          </button>
        </header>
        {landscape ? (
          <>
            <p>应用到整个节点</p>
            <div className="ink-places">
              {Object.entries(places).map(([id, name]) => (
                <button
                  key={id}
                  aria-pressed={background === id}
                  onClick={() => {
                    scene?.(id)
                    close()
                  }}
                >
                  <img src={'./wenxian/bg-' + id + '.webp'} alt="" />
                  {name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p>第 {line} 行 · 选择人物，再点姿态应用到这句对白</p>
            <div className="ink-roster">
              {roster.map((r) => (
                <button key={r.name} aria-pressed={role === r} onClick={() => focus(r)}>
                  <Sprite name="" pose={r.poses[0]} />
                  {r.name}
                </button>
              ))}
            </div>
            <div className="ink-variants">
              {role.poses.map((f) => (
                <button key={f.label} onClick={() => choose(role.name, f.label)}>
                  <Sprite name="" pose={f} />
                  {f.label}
                </button>
              ))}
            </div>
            <footer>
              <button className="secondary" onClick={() => choose('旁白')}>
                改为旁白
              </button>
              <button className="secondary" onClick={() => choose('我')}>
                改为我
              </button>
              <button className="secondary" onClick={() => choose(role.name)}>
                自动姿态
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  )
}
export function InkField({
  n,
  value,
  update,
  label,
  scene,
  placeholder,
}: {
  n: Block
  value: string
  update: (value: string) => void
  label: string
  scene?: (id: string) => void
  placeholder?: string
}) {
  const project = useStudio((s) => s.projects.find((p) => p.id === s.active)!)
  const media = available(
    project,
    useCatalog((s) => s.items),
  )
  const [row, setRow] = useState(0)
  const [open, toggle] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const lines = value.split('\n')
  const line = Math.min(row, lines.length - 1)
  const cue = parseCue(lines[line].trim(), scene ? n.speaker : '旁白')
  const role = lookup(cue.speaker)
  const frame =
    role &&
    poseOf(
      role,
      cue.pose ??
        direction(n.id, role.name, lines.slice(0, line).filter((l) => l.trim()).length, !scene),
    )
  const bg = n.visual && Object.hasOwn(places, n.visual) ? n.visual : 'village'
  const picture = media.find((i) => i.id === n.media?.background)?.src
  const custom = cue.speaker === n.media?.character && media.find((i) => i.id === n.media?.portrait)
  function choose(name: string, pose?: string) {
    const prefix = name + (pose ? '【' + pose + '】' : '') + '：'
    lines[line] = prefix + cue.text
    const offset = lines.slice(0, line + 1).join('\n').length
    update(lines.join('\n'))
    toggle(false)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(offset, offset)
    })
  }
  return (
    <div className="ink-field">
      <label>
        {label}
        <textarea
          ref={field}
          value={value}
          rows={scene ? 6 : 2}
          placeholder={placeholder ?? '每行一句，点下方图集插入人物'}
          onChange={(e) => update(e.target.value)}
          onSelect={(e) =>
            setRow(e.currentTarget.value.slice(0, e.currentTarget.selectionStart).split('\n').length - 1)
          }
        />
      </label>
      <button
        className="ink-browse"
        onClick={() => toggle(true)}
        aria-label={scene ? '打开素材图集' : label + '图集'}
      >
        {scene && (
          <span
            className="shot-thumbnail"
            style={{ backgroundImage: 'url(' + (picture ?? './wenxian/bg-' + bg + '.webp') + ')' }}
          >
            {custom ? (
              <img alt="" src={custom.src} style={{ height: '80%' }} />
            ) : (
              frame && <Sprite name={cue.speaker} pose={frame} />
            )}
          </span>
        )}
        <span className="ink-field-label">
          <BookImage size={15} />
          {scene ? '素材图集' : '人物图集'}
          <small>
            第 {line + 1} 行 · {cue.speaker}
            {frame ? ' · ' + frame.label : ''}
          </small>
        </span>
      </button>
      {open && (
        <Picker
          background={bg}
          initial={role}
          close={() => toggle(false)}
          line={line + 1}
          choose={choose}
          scene={scene}
        />
      )}
    </div>
  )
}
