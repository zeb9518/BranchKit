import { defineConfig } from '@playwright/test'
export default defineConfig({
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:5185',
    channel: 'chrome',
    viewport: { width: 1366, height: 800 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'pnpm exec vite --host 127.0.0.1 --port 5185 --strictPort',
    url: 'http://127.0.0.1:5185',
  },
  timeout: 18000,
})
