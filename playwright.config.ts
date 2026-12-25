import { defineConfig, devices } from '@playwright/test'

const OUT = 'node_modules/.cache/e2e-dist'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.cache/playwright',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 7_000 },
  reporter: 'line',
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    baseURL: 'http://localhost:5182/',
    locale: 'vi-VN',
    permissions: ['microphone'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  // Tests the production bundle in its own folder, so it neither touches dist/ nor clashes with a running dev server.
  webServer: {
    command: `npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port 5182 --strictPort`,
    url: 'http://localhost:5182/',
    reuseExistingServer: false,
  },
})
