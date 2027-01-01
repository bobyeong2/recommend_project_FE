import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:5173'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: 'npm run build && npm run preview -- --host localhost --port 5173 --strictPort',
    env: { VITE_API_BASE_URL: 'http://localhost:8000' },
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
