import { useState } from 'react'
import { ChevronLeft, LockKeyhole } from 'lucide-react'
import { roster, type Role } from './atlas.ts'
import { Sprite } from './Sprite.tsx'
import './album.css'

export function Album({ known, art }: { known: string[]; art: (key: string) => string }) {
  const [focus, select] = useState<Role>()
  const [index, pick] = useState(0)
  if (focus) {
    const pose = focus.poses[index]
    return (
      <div className="album-entry">
        <button className="album-back" onClick={() => select(undefined)}>
          <ChevronLeft />
          图鉴
        </button>
        <div className="album-art" key={pose.cell + pose.sheet}>
          <Sprite name={focus.name} pose={pose} src={art(pose.sheet)} />
        </div>
        <h3>{focus.name}</h3>
        <small>{focus.role}</small>
        <p>{focus.bio}</p>
        {focus.poses.length > 1 && (
          <div className="album-poses">
            {focus.poses.map((f, i) => (
              <button key={f.label} aria-pressed={index === i} onClick={() => pick(i)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="album-count">
        已结识　{roster.filter((r) => known.includes(r.name)).length} / {roster.length}
      </div>
      <div className="album-grid">
        {roster.map((r) => {
          const seen = known.includes(r.name)
          return (
            <button
              key={r.name}
              disabled={!seen}
              onClick={() => {
                pick(0)
                select(r)
              }}
            >
              {seen ? <Sprite name="" pose={r.poses[0]} src={art(r.poses[0].sheet)} /> : <LockKeyhole />}
              <span>{seen ? r.name : '未相逢'}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
