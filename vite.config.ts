import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { bridge } from './server/bridge.ts'
export default defineConfig({
  plugins: [react(), bridge()],
  build: { rollupOptions: { input: ['index.html', 'wenxian.html'] } },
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
})
