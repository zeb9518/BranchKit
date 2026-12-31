import { useEffect, useMemo, useRef, useState } from 'react'
import { BatteryFull, RotateCcw, Signal, Wifi, X } from 'lucide-react'
import type { Project } from '../domain/graph'
import { offline } from '../export/doubridge'
import { useCatalog, nodeArtScript, referenced } from '../assets/catalog'
import { extension, playerFor } from './extension'
const usePlayerPreview = extension?.usePreview ?? (() => '')
import runtime from 'virtual:branchkit-canvas'
const devices = [
  { name: 'iOS', w: 393, h: 852 },
  { name: 'Android', w: 360, h: 800 },
]
export function Phone({ project, close }: { project: Project; close: () => void }) {
  const [device, set] = useState(0)
  const frame = useRef<HTMLIFrameElement>(null)
  function restart() {
    // The sandboxed srcdoc has an opaque origin. Only send a fixed control message.
    frame.current?.contentWindow?.postMessage('branchkit:restart', '*')
  }
  const [time, update] = useState(new Date())
  const [{ w, h }, size] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    function resize() {
      size({ w: innerWidth, h: innerHeight })
    }
    window.addEventListener('resize', resize)
    const timer = setInterval(() => update(new Date()), 10000)
    return () => {
      window.removeEventListener('resize', resize)
      clearInterval(timer)
    }
  }, [])
  const d = devices[device]
  const scale = Math.min(1, (w - 44) / (d.w + 22), (h - 110) / (d.h + 22))
  const preview = usePlayerPreview(project, frame, close)
  const libraries = useCatalog((s) => s.items)
  const html = useMemo(
    () =>
      project.player
        ? playerFor(project)
          ? preview
          : '<p>请先在本机安装此项目的播放器。</p>'
        : offline(
            project,
            (extension?.artScript(project) ?? '') +
              nodeArtScript(project, referenced(project, libraries)) +
              runtime,
            true,
          ),
    [project, preview, libraries],
  )
  return (
    <div className="device-preview">
      <div className="phone-actions">
        <div>
          {devices.map((s, i) => (
            <button key={s.name} onClick={() => set(i)} aria-pressed={i === device}>
              {s.name}
            </button>
          ))}
        </div>
        <button title="重新试玩" aria-label="重新试玩" onClick={restart}>
          <RotateCcw size={17} />
        </button>
        <button title="关闭" aria-label="关闭项目面板" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div style={{ width: (d.w + 22) * scale, height: (d.h + 22) * scale }}>
        <div
          className={'device ' + (device ? 'android' : 'ios')}
          style={{
            transform: 'scale(' + scale + ')',
            width: d.w + 22,
            height: d.h + 22,
          }}
        >
          <i />
          <i />
          <i />
          <div className="display">
            <iframe ref={frame} title="互动预览" sandbox="allow-scripts" srcDoc={html} />
            <div aria-hidden className="system-bar">
              <b>
                {time.toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
              </b>
              <em />
              <Signal size={17} />
              <Wifi size={17} />
              <BatteryFull size={24} />
            </div>
            <div className="gesture-bar" />
          </div>
        </div>
      </div>
      <div className="phone-spec">
        {d.w} × {d.h} · 点击屏幕试玩
      </div>
    </div>
  )
}
