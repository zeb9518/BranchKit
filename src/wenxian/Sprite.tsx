import { dimensions, type Pose } from './atlas.ts'
import './sprite.css'

export function Sprite({ pose, name, src }: { pose: Pose; name: string; src?: string }) {
  if (!pose.sheet.startsWith('atlas-'))
    return (
      <span className="ink-sprite">
        <img
          alt={name}
          draggable={false}
          src={src}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'bottom center',
          }}
        />
      </span>
    )
  const { columns, rows } = dimensions(pose.sheet)
  return (
    <span className="ink-sprite" data-pose={pose.label}>
      <img
        draggable={false}
        alt={name}
        src={src ?? './wenxian/' + pose.sheet + '.webp'}
        style={{
          width: columns * 100 + '%',
          height: rows * 100 + '%',
          left: -(pose.cell % columns) * 100 + '%',
          top: -Math.floor(pose.cell / columns) * 100 + '%',
        }}
      />
    </span>
  )
}
