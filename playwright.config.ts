import { defineConfig, devices } from '@playwright/test'

const port = 3418

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  webServer: { command: `pnpm exec vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false,
    // Tests must never reach the paid API, even if a key is set on this machine.
    env: { ANTHROPIC_API_KEY: '' } },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'] } },
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
  ],
})
