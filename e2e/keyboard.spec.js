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
