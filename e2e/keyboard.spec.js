import { expect, openMap, test } from './fixtures'

test('reaches the settings without going through every event', async ({ page }) => {
  await openMap(page)
  const settings = page.getByRole('button', { name: 'Settings' })

  for (let i = 0; i < 12 && !await settings.evaluate(button => button.matches(':focus')); i++) {
    await page.keyboard.press('Tab')
  }

  await expect(settings).toBeFocused()
  await expect(settings).toHaveCSS('outline-style', 'solid')
})

test('moves through the events with the arrow keys', async ({ page }) => {
  await openMap(page)
  const card = page.locator('.event-card').last()
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')

  await page.getByTitle('Next event').focus()
  await page.keyboard.press('ArrowRight')
  await expect(card).toHaveAttribute('data-id', 'gavilars-assassination')
  await page.keyboard.press('ArrowRight')
  await expect(card).toHaveAttribute('data-id', 'dalinar-visits-the-nightwatcher')
})

test('toggles a layer', async ({ page }) => {
  await openMap(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const layer = page.getByLabel('Oathgate Locations')

  await page.getByTitle('Close').focus()
  for (let i = 0; i < 8 && !await layer.evaluate(input => input.matches(':focus')); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(layer).toBeFocused()

  await page.keyboard.press('Space')
  await expect(layer).toBeChecked()
})

test('picks a date in the calendar guide', async ({ page }) => {
  await openMap(page, '#/en-US/events/adolin-is-born')
  await page.getByTitle('How to read this?').click()
  const guide = page.locator('.calendar-guide')
  await expect(guide.getByTitle('Close')).toBeFocused()

  await guide.locator('.calendar-guide__dots button').last().press('Enter')
  await expect(guide).toContainText('1173.3.4.3')

  await guide.getByRole('button', { name: '3.4.3', exact: true }).press('ArrowRight')
  await expect(guide).toContainText('1173.3.4.4')
  await page.keyboard.press('ArrowDown')
  await expect(guide).toContainText('1173.3.5.4')

  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
})

const menus = [
  { button: 'Settings', panel: '.settings--open' },
  { button: 'Menu', panel: '.info--open' },
  { button: 'Search', panel: '.search--open' }
]

for (const { button, panel } of menus) {
  test(`closes the ${button.toLowerCase()} panel with escape`, async ({ page }) => {
    await openMap(page)
    await page.locator('.app__actions').getByRole('button', { name: button, exact: true }).click()
    await expect(page.locator(panel)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.locator(panel)).toHaveCount(0)
  })
}

test('closes only the topmost window with escape', async ({ page }) => {
  await openMap(page, '#/en-US/events/adolin-is-born')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByTitle('How to read this?').click()
  await expect(page.locator('.calendar-guide')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('.calendar-guide')).toHaveCount(0)
  await expect(page.locator('.settings--open')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('.settings--open')).toHaveCount(0)
})

test('keeps the measurement when escape closes a panel', async ({ page }) => {
  await openMap(page)
  await page.getByTitle('Measure distances').click()
  await page.locator('canvas').click({ position: { x: 640, y: 300 } })
  const start = page.locator('.measurement-result').getByRole('row', { name: 'Start' })
  await expect(start).toBeVisible()

  await page.getByRole('button', { name: 'Settings' }).click()
  // Pressing twice without releasing repeats the key, as when holding it
  await page.keyboard.down('Escape')
  await page.keyboard.down('Escape')
  await page.keyboard.up('Escape')
  await expect(page.locator('.settings--open')).toHaveCount(0)
  await expect(start).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(start).toHaveCount(0)
})

test('keeps the settings and the measurement when escape closes the spoiler warning', async ({ page }) => {
  await openMap(page)
  await page.getByTitle('Measure distances').click()
  await page.locator('canvas').click({ position: { x: 640, y: 300 } })
  const start = page.locator('.measurement-result').getByRole('row', { name: 'Start' })
  await expect(start).toBeVisible()

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.locator('.settings__tag-list li', { hasText: 'Rhythm of War' }).getByTitle('Disable').click()
  await page.evaluate(() => { window.location.hash = '#/en-US/events/taravangian-ascends' })
  await expect(page.locator('.spoiler-warning')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('.spoiler-warning')).toHaveCount(0)
  await expect(page.locator('.settings--open')).toHaveCount(1)

  await page.keyboard.press('Escape')
  await expect(page.locator('.settings--open')).toHaveCount(0)
  await page.evaluate(() => { window.location.hash = '#/en-US/events/taravangian-ascends' })
  await expect(page.locator('.spoiler-warning')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.spoiler-warning')).toHaveCount(0)
  await expect(start).toBeVisible()
})

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('jumps straight to an event', async ({ page }) => {
    await openMap(page)
    await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')
    await page.locator('.scrubber__container').evaluate((container) => {
      container.dataset.scrolls = 0
      container.addEventListener('scroll', () => container.dataset.scrolls++)
    })

    await page.getByTitle('Jump to end').click()

    await expect(page.locator('.scrubber__indicator-year')).toHaveText(/^1175/)
    await expect(page.locator('.scrubber__container')).toHaveAttribute('data-scrolls', '1')
  })
})
