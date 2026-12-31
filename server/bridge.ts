import { join } from 'node:path'
import { credentialVault } from './credentials.ts'
import { cloud } from './cloud.ts'
import type { Plugin } from 'vite'
import { library } from './library.ts'
import { projectSchema } from '../src/domain/projectFile.ts'
import { loadExtension, type PlayerExtension } from './extension.ts'
import { bundle } from './runtime.ts'
import { z } from 'zod'
export function bridge(): Plugin {
  const id = 'virtual:branchkit-canvas'
  let root = ''
  let player: PlayerExtension | undefined
  return {
    name: 'branchkit-local',
    async configResolved(config) {
      root = config.root
      if (config.command === 'serve') player = await loadExtension(root)
    },
    resolveId(name) {
      if ([id, 'virtual:branchkit-extension', 'virtual:branchkit-player'].includes(name))
        return '\0' + name
    },
    load(name) {
      if (name === '\0virtual:branchkit-extension')
        return player ? 'export { default } from "/local/editor.ts"' : 'export default undefined'
      if (name === '\0virtual:branchkit-player')
        return (
          'export default ' + JSON.stringify(player?.template(root, (f) => this.addWatchFile(f)) ?? '')
        )
      if (name === '\0' + id) {
        this.addWatchFile(root + '/src/player/canvas.ts')
        this.addWatchFile(root + '/src/domain/graph.ts')
        this.addWatchFile(root + '/src/domain/choices.ts')
        this.addWatchFile(root + '/src/domain/conditions.ts')
        this.addWatchFile(root + '/src/domain/branches.ts')
        this.addWatchFile(root + '/src/player/playback.ts')
        return 'export default ' + JSON.stringify(bundle(root))
      }
    },
    configureServer(server) {
      const db = library(root)
      const vault = credentialVault(
        process.env.BRANCHKIT_HOME ? db.home : join(root, '.branchkit-local'),
      )
      const handle = cloud(db.home, undefined, vault)
      server.middlewares.use('/__branchkit', (req, res, next) => {
        if (req.url !== '/local' && req.url !== '/cloud') {
          next()
          return
        }
        const host = req.headers.host || ''
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Content-Type', 'application/json')
        if (
          !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
          !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host) ||
          req.headers.origin !== 'http://' + host ||
          req.headers['content-type'] !== 'application/json' ||
          req.method !== 'POST'
        ) {
          res.statusCode = 403
          res.end('{}')
          return
        }
        let raw = ''
        req.setEncoding('utf8')
        req.on('data', (s) => {
          if (raw.length < 6500000) raw += s
        })
        req.on('end', async () => {
          try {
            if (raw.length >= 6500000) throw Error()
            if (req.url === '/cloud') {
              const input = JSON.parse(raw)
              const result = await handle(input)
              res.end(
                JSON.stringify(
                  input.action === 'status'
                    ? { ...result, canRemember: process.platform === 'darwin' }
                    : result,
                ),
              )
              return
            }
            const { projects } = z
              .strictObject({ projects: z.array(projectSchema).optional() })
              .parse(JSON.parse(raw))
            if (projects) db.update(projects)
            res.end(JSON.stringify(db.incoming()))
          } catch {
            res.statusCode = 400
            res.end('{}')
          }
        })
      })
    },
  }
}
