import { writeFileSync, mkdirSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import { inkProject } from '../../src/wenxian/inkProject.ts'
import { playable, toFile } from '../../src/domain/projectFile.ts'
import { inkTemplate, inkArt } from './template.ts'
import { renderInk, inkPackage } from '../../src/wenxian/render.ts'
import { artwork } from '../../src/wenxian/art.ts'

const project = playable(inkProject())
const out = 'games/wenxian/release/'
mkdirSync(out, { recursive: true })
const name = '凡人问仙'
const art = inkArt(process.cwd())
const bytes = Object.values(art).reduce(
  (sum, a) => sum + Buffer.from(a.split(',')[1], 'base64').length,
  0,
)
if (bytes > 4820 * 1024) throw Error('图片超出设计预算')
for (const { id } of artwork(project)) if (!art[id]) throw Error('缺少素材 ' + id)
const template = inkTemplate(process.cwd())
const html = renderInk(template, project, { art })
const json = JSON.stringify(toFile(project), null, 2) + '\n'
const zip = inkPackage(template, project, art)
writeFileSync(out + name + '.html', html)
writeFileSync(out + name + '.branchkit.json', json)
writeFileSync(out + name + '-BranchKit.zip', zip)
const atlasFiles: Record<string, Uint8Array> = {}
const pages = artwork(project).flatMap((a) => {
  if (a.kind !== 'atlas') return []
  const file = a.id + '.webp'
  atlasFiles[file] = Buffer.from(art[a.id].split(',')[1], 'base64')
  return [
    {
      file,
      columns: a.columns,
      rows: a.rows,
      frames: a.frames.map(({ speaker, pose, cell }) => ({
        speaker,
        pose,
        cell,
        x: (cell % a.columns) / a.columns,
        y: Math.floor(cell / a.columns) / a.rows,
        width: 1 / a.columns,
        height: 1 / a.rows,
      })),
    },
  ]
})
atlasFiles['atlas.json'] = strToU8(
  JSON.stringify({ origin: 'top-left', units: 'normalized', pages }, null, 2),
)
atlasFiles['README.md'] = strToU8(
  '人物图集包含透明 WebP 和 atlas.json。每页从左上角开始，按行排列，格子从 0 编号。x、y、width、height 为相对整张图的比例，横向乘图宽，纵向乘图高，即可得到像素裁切区域。\n',
)
writeFileSync(out + name + '-人物图集.zip', zipSync(atlasFiles, { level: 0 }))
console.log({
  nodes: project.nodes.length,
  assets: Object.keys(art).length,
  bytes,
  html: Buffer.byteLength(html),
  json: Buffer.byteLength(json),
  zip: zip.length,
})
