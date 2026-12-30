import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'
process.env.BRANCHKIT_TEST_HOME ??= mkdtempSync(join(tmpdir(), 'branchkit-web-'))
export default defineConfig({
  workers: 1,
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:5185',
    channel: 'chrome',
    viewport: { width: 1366, height: 800 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    env: { BRANCHKIT_HOME: process.env.BRANCHKIT_TEST_HOME },
    command: 'pnpm exec vite --host 127.0.0.1 --port 5185 --strictPort',
    url: 'http://127.0.0.1:5185',
  },
  timeout: 18000,
})
