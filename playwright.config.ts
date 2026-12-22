import { defineConfig, devices } from '@playwright/test'
import { testDatabase } from './e2e/testDatabase'

const port = 3418

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  webServer: { command: `pnpm exec tsx e2e/prepareDatabase.ts && pnpm exec vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false,
    // Tests must never reach the paid API, even if a key is set on this machine.
    env: { ANTHROPIC_API_KEY: '', DATABASE_URL: testDatabase, BETTER_AUTH_SECRET: 'only-for-tests-only-for-tests-only', APP_URL: `http://localhost:${port}`,
      // All tests come from one address, and none may depend on keys set on this machine.
      NEW_GUESTS_PER_ADDRESS: '1000', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' } },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'] } },
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
  ],
})
