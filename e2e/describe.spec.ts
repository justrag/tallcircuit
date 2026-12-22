import { EventEmitter, once } from 'node:events'
import { expect, test, type Page } from '@playwright/test'
import recorded from '../evaluation/recorded-haiku.json' with { type: 'json' }
import { handleChat } from '../src/server/chat'
import { fakeModel, type FakeStep } from '../src/testing/fakeModel'

/** Answers chat requests with our real server code and a fake model. Returns the requests it received. */
const answerWith = async (page: Page, ...steps: readonly [FakeStep, ...FakeStep[]]) => {
  const model = fakeModel(...steps)
  const requests: string[] = []
  await page.route('**/api/chat', async (route) => {
    const body = route.request().postData() ?? ''
    requests.push(body)
    const response = await handleChat(new Request('http://localhost/api/chat', { method: 'POST', body }), () => ({ model }))
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() })
  })
  return requests
}
const { bridge, 'missing-values': missing, 'lamp-by-resistance': question } = recorded.answers

test('describe a circuit on the home page, solve it, and undo it', async ({ page }) => {
  const requests = await answerWith(page, { call: bridge.call }, { text: bridge.text })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('A bridge')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.locator('.part')).toHaveCount(6)
  await expect(page.getByText('The Wheatstone bridge is drawn')).toBeVisible()
  // The circuit fills the canvas, although the panel below it changed size after drawing.
  await expect.poll(async () => {
    const [canvas, top, bottom] = await Promise.all([page.locator('.canvas'), page.locator('.part').nth(1), page.locator('.part').nth(2)].map((item) => item.boundingBox()))
    return canvas && top && bottom ? (bottom.y + bottom.height - top.y) / canvas.height : 0
  }).toBeGreaterThan(0.6)
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByText('148.4 Ω')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.part')).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await page.reload()
  await expect(page.locator('.part')).toHaveCount(6)
  expect(requests).toHaveLength(1)
})

test('on a phone, the reply does not cover the results', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await answerWith(page, { call: bridge.call }, { text: 'A long reply. '.repeat(40) })
  await page.goto('/edit')
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('A bridge')
  await page.getByRole('button', { name: 'Draw it' }).click()
  await expect(page.getByRole('textbox', { name: 'Ask for a change' })).toBeVisible()
  const [canvas, reply, results] = await Promise.all(['.canvas', '.describe', '.side'].map((name) => page.locator(name).boundingBox()))
  if (!canvas || !reply || !results) throw new Error('Something is not on screen')
  expect(canvas.height).toBeGreaterThan(400)
  expect(reply.y).toBeGreaterThanOrEqual(canvas.y + canvas.height - 1)
  expect(results.y).toBeGreaterThanOrEqual(reply.y + reply.height - 1)
})

test('a question can be answered, and assumed values are marked', async ({ page }) => {
  const requests = await answerWith(page, { text: question.text }, { call: missing.call }, { text: missing.text })
  await page.goto('/edit')
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('A 12 V battery and a 24 ohm lamp.')
  await page.keyboard.press('Enter')
  await expect(page.getByText('rated voltage and rated power')).toBeVisible()
  await page.getByRole('textbox', { name: 'Your answer' }).fill('12 V, 6 W')
  await page.keyboard.press('Enter')
  await expect(page.locator('.part')).toHaveCount(3)
  await expect(page.getByText('assumed', { exact: true })).toHaveCount(2)
  expect(JSON.parse(requests[1] ?? '')).toMatchObject({ messages: [{ role: 'user' }, { role: 'assistant' }, { role: 'user', text: '12 V, 6 W' }] })
})

test('without an API key, the user is told and can draw by hand', async ({ page }) => {
  await page.goto('/edit')
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('a battery and a lamp')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('AI is not set up here')
  await page.getByRole('button', { name: 'Add lamp' }).click()
  await expect(page.locator('.part')).toHaveCount(1)
})

test('a request can be stopped', async ({ page }) => {
  await page.route('**/api/chat', () => undefined)
  await page.goto('/edit')
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('a battery and a lamp')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Add lamp' })).toBeDisabled()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Add lamp' })).toBeEnabled()
})

test('the page shows how to type a resistance without the Ω sign', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('type “ohm” or “k”')).toBeVisible()
  await page.goto('/edit?example=series-parallel')
  const value = page.getByRole('textbox', { name: 'Value of R1' })
  await value.focus()
  await expect(page.getByText('Type 220 ohm or 4.7k')).toBeVisible()
  await value.fill('470 ohm')
  await page.keyboard.press('Enter')
  await expect(value).toHaveValue('470 Ω')
})

test('keeps what was typed before the page finished loading', async ({ page }) => {
  // Holds every script back until the user has typed something.
  const typed = new EventEmitter()
  const hasTyped = once(typed, 'done')
  await page.route('**/*.js', async (route) => {
    await hasTyped
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await page.getByRole('textbox', { name: 'Describe your circuit' }).fill('a battery and a lamp')
  await expect(page.getByRole('button', { name: 'Draw it' })).toBeDisabled()
  typed.emit('done')
  await expect(page.getByRole('button', { name: 'Draw it' })).toBeEnabled()
})

const CHANGE = 'Put a switch in the 330 ohm branch and make the battery 12 V.'
const askForChange = async (page: Page) => {
  const { 'switch-in-branch': answer } = recorded.changes
  const requests = await answerWith(page, { call: answer.call, tool: 'propose_changes' }, { text: answer.text })
  await page.goto('/edit?example=series-parallel')
  await page.getByRole('textbox', { name: 'Ask for a change' }).fill(CHANGE)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Suggested changes' })).toBeVisible()
  return requests
}

test('worked example 2.2: review both changes, accept, solve and undo', async ({ page }) => {
  const requests = await askForChange(page)
  expect(JSON.parse(requests[0] ?? '')).toMatchObject({ circuit: { components: [{ name: 'V1', volts: 9 }, {}, {}, {}] }, messages: [{ text: CHANGE }] })
  await expect(page.getByText('9 V → 12 V')).toBeVisible()
  await page.getByRole('button', { name: 'Accept' }).click()
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByRole('row', { name: /R1/ })).toContainText('37.5 mA')
  await page.getByRole('switch', { name: 'S1 closed' }).click()
  await expect(page.getByRole('row', { name: /R1/ })).toContainText('51.72 mA')
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.part')).toHaveCount(4)
})

test('one change can be accepted without the other', async ({ page }) => {
  await askForChange(page)
  await page.getByRole('checkbox', { name: 'Accept changes to R3, S1' }).click()
  await expect(page.locator('.part')).toHaveCount(4)
  await page.getByRole('button', { name: 'Accept 1 of 2' }).click()
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByRole('row', { name: /R3/ })).toContainText('20.69 mA')
})

test('cancelling leaves the circuit as it was, and the next request says so', async ({ page }) => {
  const requests = await askForChange(page)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('.part')).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Ask for a change' }).fill('Only the battery, please')
  await page.keyboard.press('Enter')
  await expect.poll(() => requests.length).toBe(2)
  expect(JSON.parse(requests[1] ?? '')).toMatchObject({ circuit: { components: [{ volts: 9 }, {}, {}, {}] }, messages: [{ role: 'user' }, { role: 'assistant' }, { role: 'user' }] })
})

test('the conversation is saved with the project', async ({ page }) => {
  await askForChange(page)
  await page.getByRole('button', { name: 'Accept' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForURL(/\/projects\//)
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
  await page.reload()
  await expect(page.getByText(CHANGE)).toBeVisible()
  await expect(page.locator('.part')).toHaveCount(5)
})
