import adapter from 'virtual:branchkit-extension'
import type { ComponentType, RefObject } from 'react'
import type { Project, Block } from '../domain/graph'
import type { Catalog } from '../assets/catalog'

export interface PlayerExtension {
  supports: (project: Project) => boolean
  interactive: (p: Project) => boolean
  label: string
  open: (slug: string) => boolean
  catalog: Catalog
  baseLibrary: (project: Project) => boolean
  artScript: (project: Project) => string
  sectionImage: (nodes: Block[]) => string | undefined
  sampleOutcomes: (node: Block) => Map<string, { reply?: string; failure?: string }>
  illustrated: (project: Project) => boolean
  castList: (project: Project, node: Block) => { name: string }[]
  sceneList: (project: Project) => Record<string, string>
  sceneId: (node: Block, scenes: Record<string, string>) => string
  Field: ComponentType<{
    n: Block
    value: string
    label: string
    placeholder?: string
    update: (value: string) => void
    scene?: (id: string) => void
  }>
  Preview: ComponentType<{ project: Project; start?: string; close: () => void }>
  usePreview: (p: Project, frame: RefObject<HTMLIFrameElement | null>, close: () => void) => string
  export: (p: Project, html: boolean) => Promise<string | Uint8Array<ArrayBuffer>>
}

// A local development adapter is never selected by a project-supplied path.
export const extension: PlayerExtension | undefined = adapter

export function playerFor(p: Project) {
  return p.player && extension?.supports(p) ? extension : undefined
}
