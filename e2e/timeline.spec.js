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

test('starts with the first event at the start of the timeline', async ({ page }) => {
  await openMap(page)
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')

  await page.getByTitle('Jump to start').click()
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('ca. -20000')
  await page.getByTitle('Next event').click()
  await expect(page.locator('.event-card')).toHaveAttribute('data-id', 'roshars-creation')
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

test.describe('in the order of the books', () => {
  const chooseOrder = async (page, name) => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByText(name, { exact: true }).click()
    await page.locator('.settings').getByTitle('Close').click()
    await expect(page.locator('.settings--open')).toHaveCount(0)
  }

  test('steps through the events by chapter @mobile', async ({ page }) => {
    await openMap(page, '#/en-US/events/shallan-kills-her-mother')
    await page.locator('.details').getByTitle('Close').click()
    await chooseOrder(page, 'By book')
    const card = page.locator('.event-card')
    const date = page.locator('.scrubber__indicator-year')
    await expect(date).toHaveText('1167.9')
    await expect(page.locator('.scrubber__year')).toHaveText([
      'The Way of Kings', 'Words of Radiance', 'Edgedancer', 'Oathbringer', 'Dawnshard', 'Rhythm of War', 'No chapter'
    ])

    await page.getByTitle('Next event').click()
    await expect(card.last()).toHaveAttribute('data-id', 'shallan-joins-tvlakvs-caravan')
    await expect(date).toHaveText('1173.9.8.5')

    await chooseOrder(page, 'By date')
    await expect(date).toHaveText('1173.9.8.5')
    await page.getByTitle('Previous event').click()
    await expect(card.last()).toHaveAttribute('data-id', 'amarams-arrival')
  })

  test('keeps the closest event when none is selected', async ({ page }) => {
    await openMap(page)
    const date = page.locator('.scrubber__indicator-year')
    await expect(date).toHaveText('1167.10')

    await chooseOrder(page, 'By book')
    await expect(date).toHaveText('1167.10')
    await page.getByTitle('Next event').click()
    await expect(page.locator('.event-card')).toHaveAttribute('data-id', 'gavilars-assassination')
  })

  test('closes the date form, which needs the order of the dates', async ({ page }) => {
    await openMap(page)
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByTitle('Go to Date').press('Enter')
    await expect(page.locator('.go-to-date')).toBeVisible()

    await page.getByRole('radio', { name: 'By date' }).press('ArrowDown')
    await expect(page.getByRole('radio', { name: 'By book' })).toBeChecked()
    await expect(page.locator('.go-to-date')).toHaveCount(0)
  })

  test('is kept after a reload and opens events without a chapter', async ({ page }) => {
    await openMap(page)
    await chooseOrder(page, 'By book')
    await expect(page.getByTitle('Go to Date')).toHaveCount(0)

    await page.goto('about:blank')
    await openMap(page, '#/en-US/events/kaladin-is-born')
    await expect(page.getByTitle('Go to Date')).toHaveCount(0)
    const event = page.locator('.timeline__event--active')
    const indicator = page.locator('.scrubber__indicator')
    await expect.poll(async () => {
      const [a, b] = [await event.boundingBox(), await indicator.boundingBox()]
      return Math.abs(a.x + a.width / 2 - b.x - b.width / 2)
    }).toBeLessThan(3)
  })
})
