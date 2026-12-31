import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { bridge } from './server/bridge.ts'
export default defineConfig(({ command }) => ({
  plugins: [react(), bridge()],
  publicDir: command === 'serve' && existsSync('local/public') ? 'local/public' : 'public',
  server: {
    watch: { ignored: ['**/.branchkit-local/**'] },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/.branchkit-local/**',
      ],
    },
  },
}))
