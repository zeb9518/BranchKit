import { useEffect, useMemo, useState, type RefObject } from 'react'
import type { Project } from '../domain/graph.ts'
import { useCatalog, embedded, referenced } from '../assets/catalog'
import { renderInk, inkPackage } from './render.ts'
import { artwork } from './art.ts'

export function useInkPreview(
  project: Project,
  frame: RefObject<HTMLIFrameElement | null>,
  close: () => void,
  start?: string,
) {
  const catalogs = useCatalog((s) => s.items)
  const [template, setTemplate] = useState('')
  useEffect(() => {
    if (!project.player) return
    void import('virtual:branchkit-ink').then((module) => setTemplate(module.default))
  }, [project.player])
  useEffect(() => {
    function escape(e: MessageEvent) {
      if (e.source === frame.current?.contentWindow && e.data === 'branchkit:close-ink') close()
    }
    window.addEventListener('message', escape)
    return () => window.removeEventListener('message', escape)
  }, [close, frame])
  return useMemo(
    () =>
      template
        ? renderInk(template, project, { preview: true, start, art: referenced(project, catalogs) })
        : '',
    [template, project, start, catalogs],
  )
}

async function readArt(id: string) {
  const response = await fetch('./wenxian/' + id + '.webp')
  if (!response.ok) throw Error('无法读取素材 ' + id)
  const blob = await response.blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('读取素材失败 ' + id))
    reader.readAsDataURL(blob)
  })
}

// Use the same local WebP files as preview. The editor loads no embedded image bundle.
export async function exportInk(project: Project, html: boolean) {
  const { default: template } = await import('virtual:branchkit-ink')
  const ids = ['cover', 'logo', ...artwork(project).map((a) => a.id)]
  const images = await Promise.all(ids.map(async (id) => [id, await readArt(id)] as const))
  const art = { ...Object.fromEntries(images), ...(await embedded(project)) }
  return html
    ? renderInk(template, project, { art })
    : new Uint8Array(inkPackage(template, project, art))
}
