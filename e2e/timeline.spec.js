import { expect, openMap, test } from './fixtures'

test('starts at the assassination of Gavilar @mobile', async ({ page }) => {
  await openMap(page)

  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')
})

test('steps through the events @mobile', async ({ page }) => {
  await openMap(page)
  const card = page.locator('.event-card')
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')

  await page.getByTitle('Next event').click()
  await expect(card).toHaveAttribute('data-id', 'gavilars-assassination')
  await page.getByTitle('Next event').click()
  await expect(card.last()).toHaveAttribute('data-id', 'dalinar-visits-the-nightwatcher')

  await page.getByTitle('Previous event').click()
  await expect(card.last()).toHaveAttribute('data-id', 'gavilars-assassination')
})

test('jumps to the event that matches a date', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Go to Date').click()
  await page.getByLabel('Year').fill('1150')
  await page.getByLabel('Month').fill('3')
  await page.getByLabel('Week').fill('8')
  await page.getByLabel('Day').fill('3')
  await page.getByLabel('Day').press('Enter')

  await expect(page.locator('.event-card')).toHaveAttribute('data-id', 'adolin-is-born')
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1150.3.8.3')
})

test('moves to a year without events', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Go to Date').click()
  await page.getByLabel('Year').fill('1140')
  await page.getByLabel('Year').press('Enter')

  await expect(page.locator('.scrubber__indicator-year')).toHaveText(/^114\d/)
  await expect(page.locator('.event-card')).toHaveCount(0)
})

test('moves to a month of a year without events', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Go to Date').click()
  await page.getByLabel('Year').fill('1140')
  await page.getByLabel('Month').fill('3')
  await page.getByLabel('Month').press('Enter')

  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1140')
})

test('asks for a year when the date has none', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Go to Date').click()
  await page.getByLabel('Month').fill('3')
  await page.getByLabel('Month').press('Enter')

  await expect(page.getByText('You must fill out the year!')).toBeVisible()
})
