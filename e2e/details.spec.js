import { readFileSync } from 'node:fs'
import { expect, openMap, test } from './fixtures'

test('opens an event from its card and closes it again @mobile', async ({ page }) => {
  await openMap(page)
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')

  await page.getByTitle('Next event').click()
  await page.getByRole('link', { name: 'More...' }).click()

  await expect(page).toHaveURL('/en-US/events/gavilars-assassination')
  await expect(page.locator('.details__title')).toHaveText("Gavilar's assassination")

  await page.locator('.details').getByTitle('Close').click()
  await expect(page).toHaveURL('/en-US')
  await expect(page.locator('.details')).toHaveCount(0)
})

test('opens a location by clicking on its name on the map', async ({ page }) => {
  await openMap(page, '/en-US/locations/urithiru')
  await expect(page.locator('.details__title')).toHaveText('Urithiru')
  await page.locator('.details').getByTitle('Close').click()
  await expect(page.locator('.details')).toHaveCount(0)

  // Marat is just below Urithiru, on which the camera is still centered
  await page.mouse.move(590, 500)
  await expect(page.locator('body')).toHaveCSS('cursor', 'pointer')
  await page.mouse.click(590, 500)

  await expect(page).toHaveURL('/en-US/locations/marat')
  await expect(page.locator('.details__title')).toHaveText('Marat')
})

test('follows a related character from a location', async ({ page }) => {
  await openMap(page, '/en-US/locations/urithiru')

  await page.locator('.details__related-link', { hasText: 'Dalinar Kholin' }).click()

  await expect(page).toHaveURL('/en-US/characters/dalinar')
  await expect(page.locator('.details__title', { hasText: 'Dalinar Kholin' })).toBeVisible()
})

test('follows a related event from a location', async ({ page }) => {
  await openMap(page, '/en-US/locations/urithiru')

  await page.locator('.details__related-link[href*="/events/"]').first().click()

  await expect(page).toHaveURL('/en-US/events/founding-of-the-knights-radiant-and-urithiru')
  await expect(page.locator('.details__title', { hasText: 'Founding of the Knights Radiant' })).toBeVisible()
})

test('leaves out the related events of a disabled book', async ({ page }) => {
  await openMap(page, '/en-US/locations/urithiru')
  const hidden = page.locator('.details__related-link[href$="/events/dog-and-dragon"]')
  const shown = page.locator('.details__related-link[href$="/events/first-meeting-of-monarchs"]')
  await expect(hidden).toHaveCount(1)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.locator('.settings__tag-list li', { hasText: 'Rhythm of War' }).getByTitle('Disable').click()
  await page.locator('.settings__tag-list li', { hasText: 'Dalinar' }).getByTitle('Disable').click()

  await expect(hidden).toHaveCount(0)
  await expect(shown).toHaveCount(1)
})

test('keeps the entry of a link to an event opened in a new tab', async ({ page }) => {
  await openMap(page, '/en-US/events/adolin-is-born')

  await expect(page.locator('.details__title')).toHaveText('Adolin is born')
  await expect(page).toHaveURL('/en-US/events/adolin-is-born')
  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1150.3.8.3')
})

test('has a page with its own preview for each entry', async ({ request }) => {
  const page = await request.get('/en-US/characters/dalinar/')
  expect(await page.text()).toContain('<meta property="og:title" content="Dalinar Kholin">')

  // Read from the disk, since the preview server also answers without this file, unlike GitHub Pages
  expect(readFileSync('dist/release/404.html', 'utf8')).toBe(readFileSync('dist/release/index.html', 'utf8'))
})

test('opens a link from before the entries had their own page', async ({ page }) => {
  await openMap(page, '/#/en-US/characters/dalinar')
  await expect(page.locator('.details__title')).toHaveText('Dalinar Kholin')
  await expect(page).toHaveURL('/en-US/characters/dalinar')

  // Pasted into the address bar of the open map
  await page.evaluate(() => { window.location.hash = '#/en-US/locations/urithiru' })
  await expect(page.locator('.details__title', { hasText: 'Urithiru' })).toBeVisible()
  await expect(page).toHaveURL('/en-US/locations/urithiru')
})

test('closes the entry when the next one does not exist', async ({ page }) => {
  await openMap(page, '/en-US/events/adolin-is-born')
  await expect(page.locator('.details__title')).toHaveText('Adolin is born')

  await page.evaluate(() => { window.location.hash = '#/en-US/events/unknown' })

  await expect(page.locator('.details')).toHaveCount(0)
})

test('stays where it was scrolled to while it closes', async ({ page }) => {
  await openMap(page, '/en-US/events/taravangian-ascends')
  const viewport = page.locator('.details [data-overlayscrollbars-viewport]')
  await expect(page.locator('.details-enter-active')).toHaveCount(0)
  await viewport.evaluate(element => element.scrollTo({ top: 500, behavior: 'instant' }))
  await expect.poll(() => viewport.evaluate(element => element.scrollTop)).toBe(500)

  const [before, after, imageOffset] = await page.locator('.details').evaluate((details) => {
    const top = () => Math.round(details.querySelector('.details__title').getBoundingClientRect().top)
    const imageOffset = () => getComputedStyle(details.querySelector('.details__image-art')).backgroundPositionY
    const before = top()

    return new Promise((resolve) => {
      new MutationObserver(() => resolve([before, top(), imageOffset()])).observe(details, { attributes: true, attributeFilter: ['class'] })
      details.querySelector('.details__close').click()
    })
  })

  expect(after).toBe(before)
  // The image is fixed to the window, except while the panel slides
  expect(imageOffset).toBe('500px')
})

test('names the series in the page title', async ({ page }) => {
  await openMap(page, '/en-US/locations/urithiru')

  await expect(page).toHaveTitle('Urithiru | The Stormlight Archive')
})

test.describe('with a disabled book', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.filter = JSON.stringify({ tags: ['row', 'dalinar'], separateTags: [], latestSeparatedTag: null, lockedTag: null })
    })
  })

  test('warns before opening a link to one of its events @mobile', async ({ page }) => {
    await openMap(page, '/en-US/events/taravangian-ascends')

    await expect(page.locator('.spoiler-warning')).toContainText('Rhythm of War')
    await expect(page).toHaveTitle('Map of Roshar | The Stormlight Archive')
    await expect(page.locator('.details')).toHaveCount(0)
    await expect(page.locator('.event-card')).toHaveCount(0)

    await page.getByRole('button', { name: 'Show anyway' }).click()
    await expect(page.locator('.details__title')).toHaveText('Taravangian Ascends')
    await expect(page).toHaveURL('/en-US/events/taravangian-ascends')
    await expect(page.locator('.spoiler-warning')).toHaveCount(0)

    // A confirmed entry opens again without a warning until the page is reloaded
    await page.locator('.details').getByTitle('Close').click()
    await expect(page.locator('.details')).toHaveCount(0)
    await page.goBack()
    await expect(page.locator('.details__title')).toHaveText('Taravangian Ascends')

    // The event was the active one, which is restored when the page loads
    await page.reload()
    await openMap(page, '/en-US/events/taravangian-ascends')
    await expect(page.locator('.spoiler-warning')).toBeVisible()
    await expect(page.locator('.event-card')).toHaveCount(0)
  })

  test('stays on the current entry when the warning is closed', async ({ page }) => {
    await openMap(page, '/en-US/locations/urithiru')
    const expectCurrentEntry = async () => {
      await expect(page).toHaveURL('/en-US/locations/urithiru')
      await expect(page).toHaveTitle('Urithiru | The Stormlight Archive')
      await expect(page.locator('.details__title')).toHaveText('Urithiru')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
    }
    await expectCurrentEntry()

    // Following the link again is not a confirmation, whether the warning is still open or not
    for (const locale of ['en-US', 'en-US', 'ru']) {
      await page.evaluate((hash) => { window.location.hash = hash }, `#/${locale}/events/taravangian-ascends`)
      await expect(page.locator('.spoiler-warning')).toBeVisible()
      await expectCurrentEntry()
    }

    await page.keyboard.press('Escape')
    await expect(page.locator('.spoiler-warning')).toHaveCount(0)
    await expectCurrentEntry()

    await page.evaluate(() => { window.location.hash = '#/en-US/events/taravangian-ascends' })
    await expect(page.locator('.spoiler-warning')).toBeVisible()

    // Another entry replaces the warning
    await page.evaluate(() => { window.location.hash = '#/en-US/characters/dalinar' })
    await expect(page.locator('.details__title', { hasText: 'Dalinar Kholin' })).toBeVisible()
    await expect(page.locator('.spoiler-warning')).toHaveCount(0)
  })

  test('opens the events of the other books without a warning', async ({ page }) => {
    await openMap(page, '/en-US/events/first-meeting-of-monarchs')

    await expect(page.locator('.details__title')).toBeVisible()
    await expect(page.locator('.spoiler-warning')).toHaveCount(0)
  })
})
