import { example } from './tests/fixture'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'
process.env.BRANCHKIT_TEST_HOME ??= mkdtempSync(join(tmpdir(), 'branchkit-web-'))
const projects = [example(), example(true)]
export default defineConfig({
  testDir: './tests',
  workers: 1,
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:5185',
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://127.0.0.1:5185',
          localStorage: [
            {
              name: 'branchkit.workspace.v1',
              value: JSON.stringify({ version: 0, state: { projects, active: projects[0].id } }),
            },
          ],
        },
      ],
    },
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
