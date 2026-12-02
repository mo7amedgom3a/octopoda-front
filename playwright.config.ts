import { defineConfig, devices } from '@playwright/test'

/**
 * Workflow smokes (backlog §4). They run against a real backend:
 *   cd ../octopoda-backend && docker compose up -d
 * The dev server is started here unless E2E_BASE_URL points at one already running.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  // One local backend (single import worker) serves every test: keep concurrency modest.
  workers: process.env.CI ? 2 : 3,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'pnpm dev', url: baseURL, reuseExistingServer: true, timeout: 60_000 },
})
