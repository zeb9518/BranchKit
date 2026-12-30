import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { buildSync } from 'esbuild'

export function inkArt(root: string, watch?: (file: string) => void) {
  const dir = join(root, 'public/wenxian')
  const art: Record<string, string> = {}
  for (const file of readdirSync(dir).filter((f) => /^(atlas-.+|bg-.+|logo|cover)\.webp$/.test(f))) {
    const path = join(dir, file)
    watch?.(path)
    const data = readFileSync(path)
    if (data.toString('ascii', 8, 12) !== 'WEBP') throw Error('素材格式错误 ' + file)
    art[file.slice(0, -5)] = 'data:image/webp;base64,' + data.toString('base64')
  }
  return art
}

// The studio, its mobile simulator and exported HTML embed exactly the same player.
export function inkTemplate(root: string, watch?: (file: string) => void) {
  const result = buildSync({
    absWorkingDir: root,
    entryPoints: ['src/wenxian/main.tsx'],
    bundle: true,
    write: false,
    metafile: true,
    minify: true,
    jsx: 'automatic',
    charset: 'utf8',
    target: 'es2022',
    outdir: 'dist',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const output = (ext: string) => result.outputFiles.find((f) => f.path.endsWith(ext))!.text
  const base = join(root, 'wenxian.html')
  watch?.(base)
  for (const file of Object.keys(result.metafile.inputs))
    if (file.startsWith('src/')) watch?.(join(root, file))
  return readFileSync(base, 'utf8')
    .replace('</head>', () => '<style>' + output('.css') + '</style></head>')
    .replace(
      '<script type="module" src="/src/wenxian/main.tsx"></script>',
      () =>
        '<script>/*BRANCHKIT_DATA*/\n' +
        output('.js').replaceAll('</script', '<\\/script') +
        '</script>',
    )
}
