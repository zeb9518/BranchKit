import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Project } from '../src/domain/graph.ts'

export interface PlayerExtension {
  supports: (p: Project) => boolean
  template: (root: string, watch: (path: string) => void) => string
  play: (p: Project, seed: number, choices: number[], redraw?: boolean) => unknown
  assets: (p: Project) => unknown
  export: (root: string, p: Project, html: boolean) => string | Uint8Array
}

export async function loadExtension(root: string): Promise<PlayerExtension | undefined> {
  const file = join(root, 'local', 'server', 'index.ts')
  if (existsSync(file)) return (await import(pathToFileURL(file).href)).default
}
