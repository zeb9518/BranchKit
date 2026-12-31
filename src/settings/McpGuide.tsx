import { useEffect, useRef, useState } from 'react'
import { Cable, Check, ChevronRight, Copy, ExternalLink } from 'lucide-react'
import { useStudio } from '../workspace/store'

const install =
  'codex mcp add branchkit -- "$(command -v node)" --experimental-strip-types "$PWD/server/mcp.ts"'
const example =
  '用 branchkit_create 创建《林间岔路》（1 次选择、2 个结局），用 branchkit_validate 校验并用 branchkit_play 回放两条路线。'
const tools = [
  ['list', '列出本机项目'],
  ['get', '读取项目与便签'],
  ['create', '创建并布局节点'],
  ['import', '导入为独立副本'],
  ['validate', '校验流程'],
  ['play', '回放指定分支'],
  ['assets', '生成剧本与素材清单'],
  ['export', '导出项目、网页或源工程'],
]

function Snippet({
  label,
  value,
  command = false,
  preview,
}: {
  label: string
  value: string
  command?: boolean
  preview?: string
}) {
  const [state, set] = useState<'ready' | 'done' | 'manual'>('ready')
  const text = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (state !== 'done') return
    const timer = window.setTimeout(() => set('ready'), 2000)
    return () => window.clearTimeout(timer)
  }, [state])
  useEffect(() => {
    if (state === 'manual' && text.current) window.getSelection()?.selectAllChildren(text.current)
  }, [state])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      set('done')
    } catch {
      set('manual')
    }
  }
  return (
    <div className="mcp-snippet">
      <div ref={text}>
        {preview && state !== 'manual' ? (
          <>
            <small>预期结果</small>
            {preview}
          </>
        ) : command ? (
          <code>{value}</code>
        ) : (
          value
        )}
      </div>
      <button onClick={copy} aria-label={'复制' + label} aria-live="polite">
        {state === 'done' ? <Check size={14} /> : <Copy size={14} />}
        {state === 'done'
          ? '已复制'
          : state === 'manual'
            ? '请手动复制'
            : preview
              ? '复制' + label
              : '复制'}
      </button>
    </div>
  )
}

export function McpGuide({ online }: { online: boolean }) {
  const [global, setGlobal] = useState(false)
  const project = useStudio((s) => s.projects.find((p) => p.id === s.active))
  const verify = project
    ? '仅调用 branchkit_list，返回项目 ' + project.id + ' 的名称和节点数。'
    : '仅调用 branchkit_list，返回本机项目数量。'
  return (
    <div className="hub-content mcp-guide">
      <div className="mcp-overview">
        <Cable size={20} />
        <strong>Codex · 本地 stdio</strong>
        <span role="status" className={online ? 'ready' : ''}>
          {online ? '本机桥接正常' : import.meta.env.DEV ? '本机桥接未就绪' : '静态预览'}
        </span>
      </div>
      {!online && (
        <p className="mcp-warning">
          在 BranchKit 根目录执行 <code>pnpm dev</code>，打开本机编辑器后重试。
        </p>
      )}
      <div className="segments" role="group" aria-label="接入范围">
        <button aria-pressed={!global} onClick={() => setGlobal(false)}>
          仅当前仓库
        </button>
        <button aria-pressed={global} onClick={() => setGlobal(true)}>
          跨仓库使用
        </button>
      </div>
      <h4>
        <b>1</b>
        {global ? '注册用户级服务' : '加载项目配置'}
      </h4>
      {global ? (
        <>
          <p>在 BranchKit 根目录执行（macOS / Linux）。所有仓库均可访问此项目库。</p>
          <Snippet label="安装命令" value={install} command />
        </>
      ) : (
        <p>
          在 Codex 中打开并信任 BranchKit 根目录，自动加载 <code>.codex/config.toml</code>。
        </p>
      )}
      <h4>
        <b>2</b>检查服务配置
      </h4>
      <p>
        在{global ? '目标仓库' : '根目录'}运行以下命令，确认返回 <code>enabled: true</code>。
      </p>
      <Snippet label="检查命令" value="codex mcp get branchkit" command />
      <h4>
        <b>3</b>验证项目读取
      </h4>
      <p>
        在 Codex 新对话中发送验证指令，核对 <code>branchkit_list</code> 的返回值。
      </p>
      <Snippet
        label="验证指令"
        value={verify}
        preview={project ? project.name + ' · ' + project.nodes.length + ' 个节点' : '0 个项目'}
      />
      <details>
        <summary>
          <ChevronRight size={15} />
          示例 · 创建与回放剧本
        </summary>
        <Snippet label="创作指令" value={example} />
      </details>
      <details>
        <summary>
          <ChevronRight size={15} />
          可用工具（{tools.length}）
        </summary>
        <dl>
          {tools.map(([name, description]) => (
            <div key={name}>
              <dt>
                <code>branchkit_{name}</code>
              </dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details>
        <summary>
          <ChevronRight size={15} />
          故障排查
        </summary>
        <p>
          <strong>找不到服务</strong>　检查 Node.js 版本（建议 24），在根目录执行{' '}
          <code>pnpm install</code>。在 Codex CLI 用 <code>/mcp</code> 查看活动服务。
        </p>
        <p>
          <strong>项目不一致</strong>　核对两端的仓库路径和 <code>BRANCHKIT_HOME</code>
          。桥接状态仅反映编辑器与本机服务的通信。
        </p>
        <a href="https://developers.openai.com/codex/mcp/" target="_blank" rel="noreferrer">
          Codex MCP 官方指南 <ExternalLink size={12} />
        </a>
      </details>
    </div>
  )
}
