import { qualifiedVariables } from '../domain/objects.ts'
import { useCatalog, referenced } from '../assets/catalog'
import { choiceState } from '../domain/choices'
import { useEffect, useEffectEvent, useState } from 'react'
import {
  Timer,
  LockKeyhole,
  Check,
  ChevronRight,
  Flag,
  RotateCcw,
  ArrowLeft,
  Settings2,
  Waypoints,
} from 'lucide-react'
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
  const variables = qualifiedVariables(p)
  const media = referenced(
    p,
    useCatalog((s) => s.items),
  )
  const [steps, setSteps] = useState(() => [initial(p)])
  const [error, setError] = useState('')
  const s = steps.at(-1)!,
    n = p.nodes.find((a) => a.id === s.id)!
  const [paused, pause] = useState(false)
  const choices = n.kind === 'choice' ? choiceState(n, s.values, variables) : undefined
  const seconds = choices?.blocked ? 0 : (n.timeout?.seconds ?? duration(n))
  const [remaining, setRemaining] = useState(0)
  const tick = useEffectEvent(() => next(n.timeout ? null : undefined))
  const [timer] = useState(readingTimer)
  useEffect(() => timer.clear, [timer])
  useEffect(() => {
    function update() {
      const left = timer.update(
        s.id,
        error ? 0 : seconds,
        blocked || paused || document.hidden,
        () => tick(),
        n.timeout ? setRemaining : undefined,
      )
      if (n.timeout) setRemaining(left)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
    }
  }, [timer, s, seconds, paused, blocked, error, n.timeout])
  function back() {
    let i = steps.length - 2
    while (i > 0 && !isScene(p.nodes.find((n) => n.id === steps[i].id)!)) i--
    pause(true)
    jump(steps.slice(0, i + 1))
  }
  function jump(next: typeof steps) {
    timer.clear()
    setError('')
    setSteps(next)
    onStep(next.at(-1)!.id)
  }
  function next(id?: string | null) {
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
        <Badge kind={n.timeout ? 'timedChoice' : n.kind} />
        {n.title}
        <small>第 {steps.length} 步</small>
      </div>
      {(n.stage || n.speaker) && <p>{[n.stage, n.speaker].filter(Boolean).join(' · ')}</p>}
      {n.media && (
        <div className="story-media">
          {n.media.background && media[n.media.background] && (
            <img alt="" src={media[n.media.background]} />
          )}
          {n.media.portrait && media[n.media.portrait] && (
            <img className="figure" alt={n.media.character} src={media[n.media.portrait]} />
          )}
        </div>
      )}
      <p className="narration">{n.kind === 'start' ? p.name : n.text}</p>
      {choices?.timeout && (
        <div className={'choice-countdown' + (remaining <= 3 ? ' urgent' : '')}>
          <Timer size={15} />
          <b role="timer">{remaining} 秒</b>
          <span>超时选择「{choices.timeout.label}」</span>
          <button onClick={() => pause(!paused)}>{paused ? '继续计时' : '暂停计时'}</button>
        </div>
      )}
      {!!seconds && !n.timeout && (
        <button className="playback-toggle" onClick={() => pause(!paused)}>
          {paused ? '恢复自动推进' : '自动推进 · ' + seconds + ' 秒　暂停'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {choices?.blocked && <p role="alert">当前属性没有可选项，请回退或调整触发条件。</p>}
      {choices ? (
        choices.options.map(({ port, reason }) => (
          <button key={port.id} className="answer" disabled={!!reason} onClick={() => next(port.id)}>
            <span>
              {port.label}
              {reason && <small>{reason}</small>}
            </span>
            {reason ? <LockKeyhole size={15} /> : <ChevronRight size={16} />}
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
      {!!variables.length && (
        <>
          <h4>
            <Settings2 size={15} />
            当前变量
          </h4>
          {variables.map((v) => (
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
