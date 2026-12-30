import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, cpSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { z } from 'zod'
import { id } from '../src/domain/projectFile.ts'
const cli = process.env.DOUBRIDGE_CLI || 'douyin-interact-bridge-cli'
function run(...args: string[]) {
  const r = spawnSync(cli, [...args, '--json'], { stdio: 'inherit' })
  if (r.error) throw Error('请先安装抖音官方 CLI，或设置 DOUBRIDGE_CLI 指向可执行文件。')
  if (r.status !== 0) process.exit(r.status ?? 1)
}
if (!process.argv[2]) throw Error('请指定解压后的交接包或小站源工程目录')
const input = resolve(process.argv[2])
const source = existsSync(join(input, 'source/index.html')) ? join(input, 'source') : input
const read = (path: string) => readFileSync(join(source, path), 'utf8')
const index = read('index.html')
if (!index.includes('<script src="main.js">')) throw Error('缺少 BranchKit 入口文件')
const out = mkdtempSync(join(input, 'build-'))
const dir = join(out, 'canvas')
run('template', dir, '--engine', 'canvas', '--name', 'BranchKit')
for (const path of ['scenes/feed.js', 'scenes/detail.js', 'openplay.json', 'player.js']) {
  cpSync(join(source, path), join(dir, path))
}
if (!existsSync(join(dir, 'douyin-interact-bridge-sdk.js')))
  throw Error('官方模板 SDK 路径有变，请按指引检查。')
const manifest = join(input, 'assets.json')
const art: Record<string, Record<string, string>> = Object.create(null)
if (existsSync(manifest)) {
  const items = z
    .array(
      z.object({
        kind: z.enum(['background', 'portrait']),
        nodes: z.array(id),
        path: z.string().regex(/^assets\/(bg|portrait)-[a-zA-Z0-9_-]+\.webp$/),
      }),
    )
    .parse(JSON.parse(readFileSync(manifest, 'utf8')))
  for (const entry of items) {
    const file = join(source, entry.path)
    if (!existsSync(file)) continue
    cpSync(file, join(dir, entry.path))
    for (const key of entry.nodes) (art[key] ??= {})[entry.kind] = entry.path
  }
}
writeFileSync(
  join(dir, 'index.html'),
  index.replace(
    '<script src="main.js">',
    '<script src="douyin-interact-bridge-sdk.js"></script><script src="main.js">',
  ),
)
writeFileSync(
  join(dir, 'main.js'),
  'window.branchkitArt=' + JSON.stringify(art) + ';\n' + read('main.js'),
)
run('check', dir)
run('pack', dir, '--out', join(out, 'mobile.zip'))
console.log(join(out, 'mobile.zip'))
