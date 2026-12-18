import { defineConfig } from '@playwright/test'

const port = 4273
const basePath = '/nclex-local/'
const baseURL = `http://127.0.0.1:${port}${basePath}`

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    env: { PAGES_BASE_PATH: basePath },
    url: baseURL,
  },
})
