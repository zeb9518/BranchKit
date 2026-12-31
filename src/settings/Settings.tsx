import { useModal } from '../shared/useModal'
import { defaults, patch, useCloud, autoSync, call, configure, run, sync, settings } from './cloudSync'
import { useState } from 'react'
import {
  Settings,
  ArrowLeft,
  Cable,
  Cloud,
  CloudCheck,
  CloudOff,
  Monitor,
  Moon,
  Sun,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { McpGuide } from './McpGuide'
import './settings.css'

export function CloudStatus({ saved }: { saved: boolean }) {
  const { config, syncState, last, error } = useCloud()
  const provider = config?.provider === 'cos' ? '腾讯云 COS' : '阿里云 OSS'
  const info = config
    ? [
        provider,
        config.bucket,
        last ? '上次同步 ' + last : '尚未同步',
        config.paused ? '点击重新连接' : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '点击配置云存储'
  const states = {
    loading: { label: '读取云配置中', icon: Cloud },
    syncing: { label: '云端同步中', icon: RefreshCw },
    failed: { label: '云端同步失败', icon: AlertCircle },
    connected: { label: '已连接云存储', icon: CloudCheck },
    paused: { label: '云存储已断开', icon: CloudOff },
    disconnected: { label: '未连接云存储', icon: CloudOff },
  }
  const status =
    syncState === 'idle'
      ? config?.paused
        ? 'paused'
        : config
          ? 'connected'
          : 'disconnected'
      : syncState
  const { label, icon: Icon } = states[status]
  if (!saved)
    return (
      <span role="alert" className="cloud-status failed" title="本地保存失败，请及时导出项目备份">
        <AlertCircle size={16} />
        本地保存失败
      </span>
    )
  return (
    <button
      className={'cloud-status ' + status}
      aria-label={label}
      aria-live="polite"
      title={status === 'failed' ? error || '请打开系统设置重试同步' : info}
      onClick={settings}
    >
      <Icon size={17} className={status === 'syncing' ? 'spin' : undefined} />
      <span>{label}</span>
    </button>
  )
}
export function SettingsButton() {
  return (
    <button className="icon settings-btn" aria-label="系统设置" title="系统设置" onClick={settings}>
      <Settings />
    </button>
  )
}
const media = window.matchMedia('(prefers-color-scheme: dark)')
function apply() {
  const value = localStorage.getItem('branchkit.theme') ?? 'system'
  document.documentElement.dataset.theme =
    value === 'system' ? (media.matches ? 'dark' : 'light') : value
  return value
}
apply()
media.addEventListener('change', apply)
export function SettingsDialog({ online }: { online: boolean }) {
  const [guide, showGuide] = useState(false)
  const { config, busy, error, message, auto, last, canRemember } = useCloud()
  const [theme, setTheme] = useState(() => localStorage.getItem('branchkit.theme') ?? 'system')
  const [form, set] = useState({
    ...defaults,
    remember: canRemember,
    access: '',
    secret: '',
  })
  const [editing, edit] = useState(false)
  const [confirming, confirm] = useState<'disconnect' | 'forget'>()
  function changeConnection(action: 'disconnect' | 'reconnect' | 'forget') {
    if (!config) return
    void run(async () => {
      const r = await call(action, { binding: config.target })
      if (action === 'forget') {
        autoSync(false)
        localStorage.removeItem('branchkit.last.' + config.target)
      }
      configure(r.config)
      confirm(undefined)
      return {
        disconnect: '已断开，连接配置已保留。',
        reconnect: '已重新连接云存储。',
        forget: '已忘记本机配置。本地项目和云端文件均已保留。',
      }[action]
    })
  }
  const { dialog, dismiss: close } = useModal(() => patch({ opened: false }))
  function update(fields: Partial<typeof form>) {
    set({ ...form, ...fields })
    patch({ error: '', message: '' })
  }
  const cos = form.provider === 'cos'
  function changeBucket(value: string) {
    const match =
      cos &&
      /^(?:https?:\/\/)?([a-z0-9][a-z0-9-]*-\d+)\.cos\.([a-z]+(?:-[a-z0-9]+)+)\.myqcloud\.com(?:[/?#].*)?$/i.exec(
        value.trim(),
      )
    if (match)
      update({
        bucket: match[1].toLowerCase(),
        region: match[2].toLowerCase(),
      })
    else update({ bucket: value })
  }
  const endpoint =
    cos &&
    /^[a-z0-9][a-z0-9-]*-\d+$/.test(form.bucket.trim()) &&
    /^[a-z]+(?:-[a-z0-9]+)+$/.test(form.region.trim())
      ? form.bucket.trim() + '.cos.' + form.region.trim() + '.myqcloud.com'
      : ''

  return (
    <dialog
      className="hub system"
      aria-label="系统设置"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (guide) showGuide(false)
        else if (confirming) confirm(undefined)
        else close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="hub-inside">
        <div className="hub-top">
          {guide ? (
            <button className="icon" aria-label="返回系统设置" onClick={() => showGuide(false)}>
              <ArrowLeft size={18} />
            </button>
          ) : (
            <Settings size={18} />
          )}
          <h3>{guide ? 'MCP 接入指南' : '系统设置'}</h3>
          <div className="grow" />
          {!guide && (
            <button className="mcp-entry" onClick={() => showGuide(true)}>
              <Cable size={15} />
              MCP 接入
            </button>
          )}
          <button className="icon" aria-label="关闭系统设置" onClick={close}>
            <X />
          </button>
        </div>
        {guide && <McpGuide online={online} />}
        <div className="hub-content" hidden={guide}>
          <h4>外观</h4>
          <div className="segments">
            {(
              [
                ['light', '浅色', Sun],
                ['dark', '深色', Moon],
                ['system', '跟随系统', Monitor],
              ] as const
            ).map(([key, title, Glyph]) => (
              <button
                key={key}
                aria-pressed={theme === key}
                onClick={() => {
                  localStorage.setItem('branchkit.theme', key)
                  setTheme(apply())
                }}
              >
                <Glyph size={16} />
                {title}
              </button>
            ))}
          </div>
          <hr />
          <h4>
            <Cloud size={17} />
            云端同步
            <div className="grow" />
            <small>{config?.paused ? '已断开' : config ? '已连接' : '未连接'}</small>
          </h4>
          {config === undefined ? (
            <p>云端同步需要本机开发服务。请通过 pnpm dev 打开编辑器。</p>
          ) : (
            <>
              <p>
                同步全部项目、分区、便签和自定义素材库。换设备后连接同一个私有桶和目录，点击「立即同步」即可使用图片。已同步项目的删除和恢复会同步到其他设备。永久删除会清理云端项目文件，保留共享素材。
              </p>
              {config && !editing ? (
                <>
                  <div className="bucket-status">
                    <strong>
                      {config.provider === 'cos' ? '腾讯云 COS' : '阿里云 OSS'} · {config.region}
                    </strong>
                    <div>
                      {config.bucket} / {config.prefix}
                    </div>
                    <small>
                      {last ? '上次同步 ' + last : '尚未同步'} ·{' '}
                      {config.remember ? '本机已加密保存' : '仅本次服务会话'}
                    </small>
                  </div>
                  {confirming ? (
                    <div
                      className={'connection-confirm ' + confirming}
                      role="group"
                      aria-label="确认操作"
                    >
                      <strong>
                        {confirming === 'forget' ? '忘记此存储桶的配置？' : '断开云存储连接？'}
                      </strong>
                      <p>
                        {confirming === 'forget'
                          ? '将清除本机的连接信息和密钥。下次连接需要重新填写。此操作不会删除本地项目或云端文件。'
                          : '同步将暂停。存储桶配置、密钥和项目都会保留，可以随时重新连接。'}
                      </p>
                      <div className="row">
                        <button
                          autoFocus
                          className="secondary"
                          disabled={busy}
                          onClick={() => confirm(undefined)}
                        >
                          取消
                        </button>
                        <button
                          className={'primary ' + (confirming === 'forget' ? 'destructive' : '')}
                          disabled={busy}
                          onClick={() => changeConnection(confirming)}
                        >
                          {confirming === 'forget' ? '确认忘记' : '确认断开'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {config.paused ? (
                        <p>
                          同步已暂停。
                          {!config.remember && '本次服务重启后需要重新填写密钥。'}
                          {localStorage.getItem('branchkit.auto') === config.target &&
                            '重新连接后将恢复自动同步。'}
                        </p>
                      ) : (
                        <>
                          <label className="checkline">
                            <input
                              type="checkbox"
                              checked={auto}
                              disabled={busy}
                              onChange={(e) => autoSync(e.target.checked)}
                            />
                            自动同步 · 最后一次修改 1 分钟后同步
                          </label>
                          <p>
                            编辑、删除或恢复项目以及修改素材库都会触发同步。无本地改动时不请求云端。点击「立即同步」可随时拉取其他设备的修改。每条分支更新后最多保留
                            3 份快照。清理旧版本需要 DeleteObject 权限，云端请求与存储可能产生费用。
                          </p>
                        </>
                      )}
                      <div className="row connection-actions">
                        <button
                          className={config.paused ? 'secondary danger' : 'secondary'}
                          disabled={busy}
                          onClick={() => {
                            patch({ error: '', message: '' })
                            confirm(config.paused ? 'forget' : 'disconnect')
                          }}
                        >
                          {config.paused ? '忘记配置' : '断开连接'}
                        </button>
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => {
                            const { provider, bucket, prefix, region, remember } = config
                            update({
                              provider,
                              bucket,
                              prefix,
                              region,
                              remember,
                            })
                            edit(true)
                          }}
                        >
                          更换配置
                        </button>
                        {config.paused ? (
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() => changeConnection('reconnect')}
                          >
                            <RefreshCw size={15} className={busy ? 'spin' : ''} />
                            {busy ? '连接中…' : '重新连接'}
                          </button>
                        ) : (
                          <button className="primary" disabled={busy} onClick={() => void sync()}>
                            <RefreshCw size={15} />
                            {busy ? '同步中' : '立即同步'}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <fieldset disabled={busy}>
                  <div className="segments">
                    {[
                      ['cos', '腾讯云 COS'],
                      ['oss', '阿里云 OSS'],
                    ].map(([key, title]) => (
                      <button
                        key={key}
                        aria-pressed={form.provider === key}
                        onClick={() => {
                          if (!busy && key !== form.provider)
                            update({
                              ...defaults,
                              provider: key,
                              remember: form.remember,
                              access: '',
                              secret: '',
                            })
                        }}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                  <div className="pair">
                    <label>
                      存储桶名称
                      <input
                        value={form.bucket}
                        placeholder={cos ? 'bucket-1250000000' : 'my-bucket'}
                        onChange={(e) => changeBucket(e.target.value)}
                      />
                    </label>
                    <label>
                      地域
                      <input
                        value={form.region}
                        placeholder={cos ? 'ap-guangzhou' : 'oss-cn-hangzhou'}
                        onChange={(e) => update({ region: e.target.value })}
                      />
                    </label>
                  </div>
                  {cos && (
                    <small className="endpoint-hint">
                      {endpoint
                        ? '访问域名 · ' + endpoint
                        : '可直接粘贴 COS 默认域名到存储桶名称，自动填入桶名和地域。'}
                    </small>
                  )}
                  <label>
                    同步目录
                    <input
                      value={form.prefix}
                      onChange={(e) => update({ prefix: e.target.value })}
                      placeholder="branchkit"
                    />
                  </label>
                  <div className="pair">
                    <label>
                      {cos ? 'SecretId' : 'AccessKey ID'}
                      <input
                        autoComplete="off"
                        value={form.access}
                        onChange={(e) => update({ access: e.target.value })}
                      />
                    </label>
                    <label>
                      {cos ? 'SecretKey' : 'AccessKey Secret'}
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={form.secret}
                        onChange={(e) => update({ secret: e.target.value })}
                      />
                    </label>
                  </div>
                  {canRemember && (
                    <label className="checkline">
                      <input
                        type="checkbox"
                        checked={form.remember}
                        onChange={(e) => update({ remember: e.target.checked })}
                      />
                      在本机加密保存密钥
                    </label>
                  )}
                  <p>
                    {form.remember
                      ? '密文保存在项目本地目录，解密密钥由 macOS 钥匙串保管。重启后自动恢复。'
                      : '密钥仅在本次服务会话中使用，重启后需重新填写。'}
                    测试连接仅检查列举权限。清理历史快照和永久删除需要 DeleteObject 权限。
                  </p>
                  <div className="row">
                    {config && (
                      <button
                        className="secondary"
                        onClick={() => {
                          edit(false)
                          update({ secret: '', access: '' })
                        }}
                      >
                        取消
                      </button>
                    )}
                    <button
                      className="secondary"
                      onClick={() =>
                        void run(async () => {
                          await call('test', { config: form })
                          return '目录访问测试通过。点击「保存配置」启用此连接。'
                        })
                      }
                    >
                      测试连接
                    </button>
                    <button
                      className="primary"
                      onClick={() =>
                        void run(async () => {
                          const r = await call('save', { config: form })
                          autoSync(false)
                          configure(r.config)
                          edit(false)
                          set({ ...defaults, secret: '', access: '' })
                          return '配置已保存，点击立即同步开始传输'
                        })
                      }
                    >
                      {busy ? '连接中…' : '保存配置'}
                    </button>
                  </div>
                </fieldset>
              )}
            </>
          )}
          {(error || message) && (
            <p className={'feedback ' + (error ? 'bad' : '')} role="status">
              {error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              {error || message}
            </p>
          )}
        </div>
      </div>
    </dialog>
  )
}
