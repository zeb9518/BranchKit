import { strToU8, zipSync } from 'fflate'
import type { Project } from '../domain/graph.ts'
import { playable } from '../domain/projectFile.ts'
import { assets, guide, script } from './handoff.ts'

function data(p: Project) {
  const { name, nodes, variables, objects, genre } = playable(p)
  return JSON.stringify({
    name,
    genre,
    objects,
    variables,
    nodes: nodes.map(({ position, visual, ...n }) => n),
  }).replaceAll('<', '\\u003c')
}
const head =
  '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="openplay-orientation" content="portrait"><title>BranchKit</title><style>body{margin:0;overflow:hidden;background:#10222e}canvas{display:block;touch-action:manipulation}</style></head><body>'
export function offline(p: Project, runtime: string, phone = false) {
  return (
    head +
    '<script>' +
    (phone ? 'window.phonePreview=true;' : '') +
    'window.branchkit=' +
    data(p) +
    ';\n' +
    runtime +
    '</script></body></html>'
  )
}
export function projectSource(p: Project, runtime: string) {
  return {
    'index.html': head + '<script src="main.js"></script></body></html>',
    'main.js': `window.branchkit=${data(p)};
const ready = window.dy?.deferFeedReady?.();
window.branchkitReady = () => ready?.();
let mounted = false;
function mount({scene}) {
 if (mounted) return;
 mounted = true;
 const entry = scene === 'detail' ? import('../scenes/detail.js') : import('../scenes/feed.js');
 entry.then(module => module.play());
}
if (window.dy) dy.onLifecycleChange(mount);
else mount({scene:'feed'});`,
    'player.js': runtime,
    'openplay.json': JSON.stringify({
      orientation: 'portrait',
      feedOrientation: 'portrait',
      customDetailEntryButton: true,
      detailEntry: 'scenes/detail.js',
    }),
    'scenes/feed.js':
      "export async function play(){await import('../../player.js');import('../detail.js');}",
    'scenes/detail.js': "export async function play(){await import('../../player.js');}",
  }
}
export function sourceZip(p: Project, runtime: string, handoff = false) {
  const files: Record<string, string> = {}
  for (const [path, s] of Object.entries(projectSource(p, runtime)))
    files[(handoff ? 'source/' : '') + path] = s
  if (handoff)
    Object.assign(files, {
      'README.md': guide,
      'script.md': script(p),
      'assets.json': JSON.stringify(assets(p), null, 2),
      'story.json': data(p),
      'preview.html': offline(p, runtime),
    })
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, s]) => [path, strToU8(s)])))
}
