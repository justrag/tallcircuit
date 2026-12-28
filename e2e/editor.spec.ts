import { expect, test, type Page } from '@playwright/test'

const row = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('textbox', { name: `Name of ${name}` }) })
const setValue = async (page: Page, name: string, value: string) => {
  await page.getByRole('textbox', { name: `Value of ${name}` }).fill(value)
  await page.keyboard.press('Enter')
}

/** Drags a wire between two terminals, given as "R1.a". */
const wire = async (page: Page, from: string, to: string) => {
  const centre = async (terminal: string) => {
    const [name = '', side = ''] = terminal.split('.')
    const box = await page.locator('.react-flow__node').filter({ has: page.locator('.part-name', { hasText: new RegExp(`^${name}$`) }) }).locator(`[data-handleid="${side}"]`).boundingBox()
    if (!box) throw new Error(`Terminal ${terminal} is not on screen`)
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  await page.mouse.move(...(await centre(from)))
  await page.mouse.down()
  await page.mouse.move(...(await centre(to)), { steps: 8 })
  await page.mouse.up()
}

test('build example 2.1 by hand and solve it', async ({ page }) => {
  await page.goto('/edit')
  for (const part of ['battery', 'resistor', 'resistor', 'resistor']) await page.getByRole('button', { name: `Add ${part}` }).click()
  await setValue(page, 'R2', '220')
  await setValue(page, 'R3', '330')
  for (const [from, to] of [['V1.a', 'R1.a'], ['R1.b', 'R2.a'], ['R2.a', 'R3.a'], ['R2.b', 'R3.b'], ['R3.b', 'V1.b']] as const) await wire(page, from, to)
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByText('232 Ω')).toBeVisible()
  await expect(row(page, 'R1')).toContainText('38.79 mA')
  await expect(row(page, 'R2')).toContainText('23.28 mA')
  await expect(row(page, 'R3')).toContainText('15.52 mA')
  await page.getByRole('button', { name: 'Tidy up' }).click()
  await expect(row(page, 'R1')).toContainText('38.79 mA')
})

test('build and solve a circuit with only the keyboard', async ({ page }) => {
  const { keyboard } = page
  const focused = page.locator(':focus')
  /** Presses Tab until something with this name has the focus, as a user would. */
  const tabTo = async (name: string) => {
    for (let presses = 0; presses < 60; presses += 1) {
      await keyboard.press('Tab')
      if ((await focused.count()) === 1 && (await focused.evaluate((element) => element.getAttribute('aria-label') ?? element.textContent)).trim() === name) return
    }
    throw new Error(`Tab never reached ${name}`)
  }
  await page.goto('/edit')
  await expect(page.getByRole('button', { name: 'Add battery' })).toBeEnabled()
  await page.getByRole('button', { name: 'Add battery' }).focus()
  await keyboard.press('Enter')
  await tabTo('Add resistor')
  await keyboard.press('Enter')
  await keyboard.press('Enter')

  const status = page.getByRole('form', { name: 'Connections' }).getByRole('status')
  for (const [from, to, result] of [
    ['V1, +', 'R1, top', 'V1, + side: connected to R1 top end.'],
    ['R1, b', 'R2, top', 'R1, bottom end: connected to R2 top end.'],
    ['R2, b', 'V1', 'R2, bottom end: connected to V1 − side.'],
  ] as const) {
    // From the list of ends, C is a letter to search for, so the shortcut is used from the button.
    await keyboard.press('c')
    await expect(page.getByRole('combobox', { name: 'End' })).toBeFocused()
    await keyboard.type(from)
    await keyboard.press('Tab')
    await keyboard.press('Tab')
    await expect(page.getByRole('combobox', { name: 'Connect to' })).toBeFocused()
    await keyboard.type(to)
    // Nobody can type the − of "V1, − side", but it is one step below "V1, + side".
    if (to === 'V1') await keyboard.press('ArrowDown')
    await keyboard.press('Tab')
    await keyboard.press('Enter')
    await expect(status).toHaveText(result)
  }
  await keyboard.press('Control+Enter')
  await expect(row(page, 'R1')).toContainText('45 mA')
})

test('move a part with the arrow keys', async ({ page }) => {
  await page.goto('/edit?example=series-parallel')
  const part = page.locator('.react-flow__node').filter({ hasText: 'R3' })
  const place = async () => (await part.getAttribute('style'))?.match(/translate\([^)]*\)/)?.[0]
  await part.focus()
  await page.keyboard.press('Enter')
  const before = await place()
  await page.keyboard.press('ArrowRight')
  await expect.poll(place).not.toBe(before)
  await page.keyboard.press('Control+z')
  await expect.poll(place).toBe(before)
})

test('clicking a switch on the diagram changes the lamps', async ({ page }) => {
  await page.goto('/edit?example=bypass')
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByText('25% glow')).toHaveCount(2)
  await page.locator('.react-flow__node').filter({ hasText: 'S1' }).click()
  await expect(page.getByText('100% glow')).toBeVisible()
  await expect(page.getByText('off', { exact: true })).toBeVisible()
})

test('drag, undo, redo and reload', async ({ page }) => {
  await page.goto('/edit?example=series-parallel')
  const part = page.locator('.react-flow__node').filter({ hasText: 'R1' })
  const place = async () => (await part.getAttribute('style'))?.match(/translate\([^)]*\)/)?.[0]
  const before = await place()
  const box = await part.boundingBox()
  if (!box) throw new Error('R1 is not on screen')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y - 20, { steps: 8 })
  await page.mouse.up()
  const after = await place()
  expect(after).not.toBe(before)
  await page.keyboard.press('Control+z')
  await expect.poll(place).toBe(before)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(place).toBe(after)
  await page.reload()
  await expect.poll(place).toBe(after)
})

test('delete a wire, then a part, with the keyboard', async ({ page }) => {
  await page.goto('/edit?example=series-parallel')
  await expect(page.locator('.react-flow__edge')).toHaveCount(7)
  await page.locator('.react-flow__edge').first().focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Delete')
  await expect(page.locator('.react-flow__edge')).toHaveCount(6)
  await page.locator('.react-flow__node').filter({ hasText: 'R3' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Delete')
  await expect(row(page, 'R3')).toHaveCount(0)
})

test('a small screen can solve but not edit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/edit?example=bypass')
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByText('25% glow').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add lamp' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: /^(Value|Name) of (?!this circuit)/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
})

for (const [width, height] of [[1280, 720], [1024, 768], [800, 900], [390, 800]] as const) {
  test(`labels and results fit at ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/edit?example=nested')
    await page.getByRole('button', { name: 'Solve' }).click()
    await expect(page.getByText('74.05 mA').first()).toBeVisible()
    const overflow = await page.locator('.side').evaluate((side) => side.scrollWidth - side.clientWidth)
    expect(overflow).toBe(0)
    const canvas = await page.locator('.canvas').boundingBox()
    if (!canvas) throw new Error('The canvas is not on screen')
    for (const label of await page.locator('.part-label').all()) {
      const box = await label.boundingBox()
      if (!box) throw new Error('A label is not on screen')
      expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + canvas.width)
      expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + canvas.height)
    }
  })
}

for (const example of ['bypass', 'series-parallel', 'switched-branch', 'bridge', 'nested']) {
  test(`a part added to ${example} is visible and touches no wire`, async ({ page }) => {
    await page.goto(`/edit?example=${example}`)
    await page.getByRole('button', { name: 'Add resistor' }).click()
    const added = page.locator('.react-flow__node.selected .part')
    // Not exactly 1, because of rounding.
    await expect(added).toBeInViewport({ ratio: 0.99 })
    const box = await added.boundingBox()
    const canvas = await page.locator('.canvas').boundingBox()
    if (!box || !canvas) throw new Error('The new part is not on screen')
    expect(box.x).toBeGreaterThanOrEqual(canvas.x)
    expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + canvas.width)
    expect(box.y).toBeGreaterThanOrEqual(canvas.y)
    expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + canvas.height)
    const touching = await page.locator('.react-flow__edge-path').evaluateAll((paths, { x, y, width, height }) =>
      paths.filter((path) => {
        if (!(path instanceof SVGPathElement)) return false
        const toScreen = path.getScreenCTM()
        return Array.from({ length: Math.ceil(path.getTotalLength()) + 1 }, (_, at) => path.getPointAtLength(at).matrixTransform(toScreen ?? undefined))
          .some((point) => point.x > x - 4 && point.x < x + width + 4 && point.y > y - 4 && point.y < y + height + 4)
      }).length, box)
    expect(touching).toBe(0)
  })
}

test('drag a new part onto a wire to insert it', async ({ page }) => {
  await page.goto('/edit?example=bypass')
  const hint = page.getByText('or drag an unconnected part onto a wire')
  await expect(hint).toHaveCount(0)
  await page.getByRole('button', { name: 'Add resistor' }).click()
  await expect(hint).toBeVisible()
  await setValue(page, 'R1', '24')
  const part = await page.locator('.react-flow__node.selected').boundingBox()
  const battery = await page.locator('.react-flow__node').filter({ hasText: 'V1' }).boundingBox()
  if (!part || !battery) throw new Error('A part is not on screen')
  await page.mouse.move(part.x + part.width / 2, part.y + part.height / 2)
  await page.mouse.down()
  // React Flow notes where the part was grabbed at the first movement, so start with a small one, as a hand does.
  await page.mouse.move(part.x + part.width / 2 + 2, part.y + part.height / 2)
  // The wire that leaves the top of the battery runs straight up from it.
  await page.mouse.move(battery.x + battery.width / 2 + 6, battery.y - battery.height, { steps: 12 })
  await expect(hint).toHaveCount(0)
  const dragged = await page.locator('.react-flow__node.selected').boundingBox()
  if (!dragged) throw new Error('R1 is not on screen')
  // On the wire, and still under the pointer.
  expect(Math.abs(dragged.x + dragged.width / 2 - (battery.x + battery.width / 2))).toBeLessThan(1)
  expect(Math.abs(dragged.y + dragged.height / 2 - (battery.y - battery.height))).toBeLessThan(20)
  await page.mouse.up()
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByText('72 Ω')).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(hint).toBeVisible()
})
