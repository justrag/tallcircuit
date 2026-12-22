import { expect, test } from '@playwright/test'

test('a recorded answer plays without the AI, including the change', async ({ page }) => {
  const live: string[] = []
  page.on('request', (request) => { if (request.url().includes('/api/chat')) live.push(request.url()) })
  await page.goto('/')
  await page.getByRole('link', { name: 'Draw a circuit, then change it' }).click()
  await expect(page.getByText('Recorded from Claude Haiku')).toBeVisible()
  await expect(page.locator('.part')).toHaveCount(4)
  // What the AI said can be read without scrolling.
  await expect(page.getByText('I drew the circuit.')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Play the next question' }).click()
  await page.getByRole('button', { name: /^Accept/ }).click()
  await expect(page.locator('.part')).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Play the next question' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByRole('table')).toContainText('12 V')

  // The work is kept, and the recording does not start again over it.
  await page.reload()
  await expect(page.locator('.part')).toHaveCount(5)
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByRole('button', { name: 'Play the recording' }).click()
  await expect(page.locator('.part')).toHaveCount(4)
  expect(live).toEqual([])
})

test('signing in is hidden until it is set up, and the app reports that it is healthy', async ({ page, request }) => {
  await page.goto('/projects')
  await expect(page.getByText('Your projects belong to this browser')).toBeVisible()
  await expect(page.getByRole('button', { name: /Sign in/ })).toHaveCount(0)
  expect(await (await request.get('/api/health')).text()).toBe('ok')
  // Only the way back from GitHub or Google is open. The rest of the sign-in library is not.
  expect((await request.post('/api/auth/sign-in/anonymous', { data: {} })).status()).toBe(404)
})
