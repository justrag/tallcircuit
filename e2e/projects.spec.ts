import { expect, test, type Page } from '@playwright/test'

const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })
const saved = (page: Page) => page.getByRole('button', { name: 'Saved' })
const valueOf = (page: Page, name: string) => page.getByRole('textbox', { name: `Value of ${name}` })
const setValue = async (page: Page, name: string, text: string) => {
  await valueOf(page, name).fill(text)
  await page.keyboard.press('Enter')
}

/** Saves the bridge example as a new project, and returns its address. */
const saveBridge = async (page: Page) => {
  await page.goto('/edit?example=bridge')
  await expect(page.locator('.part')).toHaveCount(6)
  await save(page).click()
  await page.waitForURL(/\/projects\/[\w-]{36}$/)
  await expect(saved(page)).toBeVisible()
  return page.url()
}

test('save, reload, change, view an old version and restore it', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))
  const url = await saveBridge(page)
  await page.reload()
  await expect(page.locator('.part')).toHaveCount(6)
  await setValue(page, 'R5', '75')
  await page.keyboard.press('Control+s')
  await expect(saved(page)).toBeVisible()

  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByText('This is the current version.')).toBeVisible()
  await page.getByRole('link', { name: 'Version 1', exact: true }).click()
  await expect(page.locator('.history-canvas').getByText('50 Ω')).toBeVisible()
  await page.getByRole('link', { name: 'Compare version 2 with version 1' }).click()
  await expect(page.getByRole('heading', { name: 'Changes from version 1 to version 2' })).toBeVisible()
  await expect(page.getByText('50 Ω → 75 Ω')).toBeVisible()
  await expect(page.locator('.history-canvas').getByText('was 50 Ω')).toBeVisible()
  await page.getByRole('link', { name: 'Stop comparing' }).click()
  await page.getByRole('button', { name: 'Restore version 1' }).click()
  await page.waitForURL(url)
  await expect(valueOf(page, 'R5')).toHaveValue('50 Ω')
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByText('restored from version 1, current')).toBeVisible()
  expect(errors).toEqual([])
})

test('the first save keeps undo, and leaves the example as it was', async ({ page }) => {
  await page.goto('/edit?example=bridge')
  await setValue(page, 'R5', '75')
  await page.getByRole('textbox', { name: 'Name of this circuit' }).fill('My bridge')
  await page.keyboard.press('Enter')
  await save(page).click()
  await page.waitForURL(/\/projects\//)
  await expect(page).toHaveTitle('My bridge – TallCircuit')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(valueOf(page, 'R5')).toHaveValue('50 Ω')
  await expect(save(page)).toBeEnabled()
  await page.goto('/edit?example=bridge')
  await expect(valueOf(page, 'R5')).toHaveValue('50 Ω')
})

test('unsaved changes survive a reload and can still be saved', async ({ page }) => {
  await saveBridge(page)
  await setValue(page, 'R5', '75')
  await page.reload()
  await expect(valueOf(page, 'R5')).toHaveValue('75 Ω')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
  await page.reload()
  await expect(valueOf(page, 'R5')).toHaveValue('75 Ω')
  await expect(saved(page)).toBeVisible()
})

test('two tabs: the second cannot overwrite the first, and can discard or keep its changes', async ({ page, context }) => {
  const url = await saveBridge(page)
  const other = await context.newPage()
  await other.goto(url)
  await setValue(other, 'R5', '20')
  await setValue(page, 'R5', '75')
  await save(page).click()
  await expect(saved(page)).toBeVisible()

  await save(other).click()
  await expect(other.getByText('saved in another tab')).toBeVisible()
  await other.getByRole('button', { name: 'Save mine as a new project' }).click()
  await expect(other).not.toHaveURL(url)
  await expect(valueOf(other, 'R5')).toHaveValue('20 Ω')
  await expect(saved(other)).toBeVisible()

  await other.goto(url)
  await expect(valueOf(other, 'R5')).toHaveValue('75 Ω')
  await setValue(other, 'R1', '1k')
  await save(other).click()
  await expect(saved(other)).toBeVisible()
  await setValue(page, 'R5', '33')
  await save(page).click()
  await page.getByRole('button', { name: 'Discard mine and open the newer version' }).click()
  await expect(valueOf(page, 'R1')).toHaveValue('1 kΩ')
  await expect(valueOf(page, 'R5')).toHaveValue('75 Ω')
  await expect(saved(page)).toBeVisible()
})

test('another browser cannot open the project or its history', async ({ page, browser }) => {
  const url = await saveBridge(page)
  const stranger = await (await browser.newContext()).newPage()
  for (const address of [url, `${url}/history`, '/projects/not-an-id']) {
    const response = await stranger.goto(new URL(address, url).href)
    await expect(stranger.getByRole('heading', { name: 'This project cannot be opened' })).toBeVisible()
    expect(response?.status()).toBe(404)
    expect(await response?.text()).not.toContain('Bridge')
  }
  await stranger.goto(new URL('/projects', url).href)
  await expect(stranger.getByText('You have no saved projects yet')).toBeVisible()
  await stranger.context().close()
})

test('rename and delete a project', async ({ page }) => {
  await saveBridge(page)
  await page.getByRole('link', { name: 'Projects' }).click()
  await page.getByRole('button', { name: 'Rename Bridge' }).click()
  await page.getByRole('textbox', { name: 'Name of Bridge' }).fill('Renamed')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: 'Renamed' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Delete Renamed' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('You have no saved projects yet')).toBeVisible()
})

test('if the server fails, the user is told and nothing is lost', async ({ page }) => {
  await saveBridge(page)
  await setValue(page, 'R5', '75')
  await page.route('**/_serverFn/**', (route) => route.abort())
  await save(page).click()
  await expect(page.getByRole('alert')).toContainText('not available')
  await page.unroute('**/_serverFn/**')
  await save(page).click()
  await expect(saved(page)).toBeVisible()
})
