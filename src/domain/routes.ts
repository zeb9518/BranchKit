import { block, height, outputs, uid, width, type Block, type Project } from './graph.ts'

export function incomingRoutes(nodes: Block[]) {
  const routes = new Map<string, string[]>()
  for (const n of nodes) {
    for (const port of outputs(n)) {
      if (!port.to) continue
      const from = routes.get(port.to) ?? []
      from.push(n.title + (n.ports.length > 1 || port.id.startsWith('risk:') ? ' · ' + port.label : ''))
      routes.set(port.to, from)
    }
  }
  return routes
}

// Keep the original option intact. The new scene reconnects to the same downstream node.
export function addSideStory(p: Project, choiceId: string, portId: string) {
  const choice = p.nodes.find((n) => n.id === choiceId)
  const to = choice?.ports.find((o) => o.id === portId)?.to
  if (!choice || choice.kind !== 'choice' || !to || !p.nodes.some((n) => n.id === to)) return
  const scene = block(
    'story',
    choice.position.x + width(choice.kind) + 90,
    choice.position.y + height(choice) + 80,
  )
  while (
    p.nodes.some(
      (n) =>
        scene.position.x < n.position.x + width(n.kind) + 20 &&
        n.position.x < scene.position.x + width(scene.kind) + 20 &&
        scene.position.y < n.position.y + height(n) + 24 &&
        n.position.y < scene.position.y + height(scene) + 24,
    )
  ) {
    scene.position.y += height(scene) + 50
  }
  scene.stage = choice.stage
  if (p.player) {
    scene.visual = choice.visual
    scene.timing = { mode: 'manual' }
  }
  scene.title = '支线剧情'
  scene.ports[0].to = to
  choice.ports.push({ id: uid(), label: '探索支线', to: scene.id })
  p.nodes.push(scene)
  return scene.id
}
