import { buildSync } from 'esbuild'
import { resolve } from 'node:path'
export function bundle(root: string) {
  return buildSync({
    entryPoints: [resolve(root, 'src/player/canvas.ts')],
    bundle: true,
    write: false,
    platform: 'browser',
    target: 'es2020',
    minify: true,
    charset: 'utf8',
  }).outputFiles[0].text
}
