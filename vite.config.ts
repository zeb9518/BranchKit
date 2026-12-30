import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { bridge } from './server/bridge.ts'
export default defineConfig({ plugins: [react(), bridge()] })
