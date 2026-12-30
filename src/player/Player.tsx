import { useEffect, useEffectEvent, useState } from 'react'
import { Check, ChevronRight, Flag, RotateCcw, ArrowLeft, Settings2, Waypoints } from 'lucide-react'
import { initial, type Project } from '../domain/graph'
import { Badge } from '../shared/NodeBadge'
import { duration, isScene, readingTimer, toScene } from './playback'
export function Player({
  p,
  onStep,
  blocked,
}: {
  blocked: boolean
  p: Project
  onStep: (id: string) => void
}) {
  const [steps, setSteps] = useState(() => [initial(p)])
  const [error, setError] = useState('')
  const s = steps.at(-1)!,
    n = p.nodes.find((a) => a.id === s.id)!
  const [paused, pause] = useState(false)
  const seconds = duration(n)
  const tick = useEffectEvent(() => next())
  const [timer] = useState(readingTimer)
  useEffect(() => timer.clear, [timer])
  useEffect(() => {
    function update() {
      timer.update(s.id, error ? 0 : seconds, blocked || paused || document.hidden, () => tick())
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
    }
  }, [timer, s, seconds, paused, blocked, error])
  function back() {
    let i = steps.length - 2
    while (i > 0 && !isScene(p.nodes.find((n) => n.id === steps[i].id)!)) i--
    pause(true)
    jump(steps.slice(0, i + 1))
  }
  function jump(next: typeof steps) {
    setError('')
    setSteps(next)
    onStep(next.at(-1)!.id)
  }
  function next(id?: string) {
    try {
      pause(false)
      jump([...steps, ...toScene(p, s, id)])
    } catch (err) {
      setError(String(err))
    }
  }
  return (
    <>
      <div className="type-label">
        <Badge kind={n.kind} />
        {n.title}
        <small>第 {steps.length} 步</small>
      </div>
      {(n.stage || n.speaker) && <p>{[n.stage, n.speaker].filter(Boolean).join(' · ')}</p>}
      <p className="narration">{n.kind === 'start' ? p.name : n.text}</p>
      {!!seconds && (
        <button className="playback-toggle" onClick={() => pause(!paused)}>
          {paused ? '恢复自动推进' : '自动推进 · ' + seconds + ' 秒　暂停'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {n.kind === 'choice' ? (
        n.ports.map((o) => (
          <button key={o.id} className="answer" onClick={() => next(o.id)}>
            {o.label}
            <ChevronRight size={16} />
          </button>
        ))
      ) : n.kind === 'end' ? (
        <div className="message ok">
          <Flag size={17} />
          已到达结局
        </div>
      ) : (
        <button className="primary wide" onClick={() => next()}>
          {n.kind === 'start' ? '开始试玩' : '继续'}
          <ChevronRight size={15} />
        </button>
      )}
      <div className="row actions">
        <button className="secondary" disabled={steps.length === 1} onClick={back}>
          <ArrowLeft size={15} />
          上一步
        </button>
        <button
          className="secondary"
          onClick={() => {
            pause(false)
            jump([initial(p)])
          }}
        >
          <RotateCcw size={15} />
          重新开始
        </button>
      </div>
      {!!p.variables.length && (
        <>
          <h4>
            <Settings2 size={15} />
            当前变量
          </h4>
          {p.variables.map((v) => (
            <div className="value" key={v.id}>
              {v.name}
              <b>{s.values[v.id]}</b>
            </div>
          ))}
        </>
      )}
      <h4>
        <Waypoints size={15} />
        执行路径
      </h4>
      <div className="timeline">
        {steps.map((s, i) => (
          <div key={i}>
            <Check size={14} />
            <div>
              {p.nodes.find((n) => n.id === s.id)?.title}
              <small>{steps[i + 1]?.note}</small>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
