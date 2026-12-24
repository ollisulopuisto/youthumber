// The built app in a real browser: what jsdom cannot see (layout, the fabric canvas, pointer
// and keyboard, a downloaded file). Everything else is tested with Vitest in src/test.
import { defineConfig } from '@playwright/test'

const port = 5198

export default defineConfig({
  testDir: 'browser-tests',
  outputDir: 'node_modules/.cache/browser-tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A test that passes only on the second try is broken: no retries.
  retries: 0,
  reporter: 'list',
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${port}`,
    browserName: 'chromium',
    locale: 'en-US',
    colorScheme: 'light',
    viewport: { width: 1440, height: 900 },
    actionTimeout: 5_000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    timeout: 60_000,
    // The Mac app's own server is not there; the proxy says so for every page.
    stderr: 'ignore',
  },
})
