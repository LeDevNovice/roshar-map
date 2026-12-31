import { expect, openMap, test } from './fixtures'

/**
 * Counts the pixels in the color of the line of a journey, in the middle of the map.
 * @param {import('@playwright/test').Page} page - The page to use.
 * @returns {Promise<number>} - The number of pixels.
 */
async function countLinePixels (page) {
  const image = await page.screenshot({ clip: { x: 400, y: 100, width: 600, height: 250 } })

  return await page.evaluate(async (url) => {
    const image = Object.assign(document.createElement('img'), { src: url })
    await image.decode()
    const context = document.createElement('canvas').getContext('2d')
    Object.assign(context.canvas, { width: image.width, height: image.height })
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    return data.filter((red, i) => i % 4 === 0 && Math.abs(red - 250) < 4 && Math.abs(data[i + 1] - 241) < 4 && Math.abs(data[i + 2] - 219) < 4).length
  }, `data:image/png;base64,${image.toString('base64')}`)
}

/**
 * Prepares the stored state before the app starts.
 * @param {import('@playwright/test').Page} page - The page to use.
 * @param {string} lockedTag - The tag to which the navigation is locked.
 * @param {string} activeEvent - The active event.
 */
async function lockTimeline (page, lockedTag, activeEvent) {
  await page.addInitScript(([lockedTag, activeEvent]) => {
    localStorage.setItem('activeEvent', activeEvent)
    localStorage.setItem('filter', JSON.stringify({ tags: [], separateTags: [lockedTag], latestSeparatedTag: null, lockedTag }))
  }, [lockedTag, activeEvent])
}

test('follows the journey of a character @mobile', async ({ page, isMobile }) => {
  await openMap(page, '#/en-US/characters/shallan')
  await page.getByRole('button', { name: 'Show journey' }).click()

  const panel = page.locator('.journey-panel')
  await expect(page).toHaveURL(/#\/en-US$/)
  await expect(panel.getByRole('heading')).toHaveText('Shallan')
  await expect(panel.getByText('Known stops, not the exact route.')).toHaveCount(isMobile ? 0 : 1)
  await expect(page.locator('.event-card__name')).toHaveText('Shallan is born')

  await page.getByTitle('Next event').click()
  await expect(page.locator('.event-card__name', { hasText: 'Shallan bonds Testament' })).toBeVisible()

  await panel.getByRole('button', { name: 'Shallan' }).click()
  await expect(panel.getByText('Known stops, not the exact route.')).toHaveCount(isMobile ? 1 : 0)

  await panel.getByTitle('Close').click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.separate-timeline-overview')).toHaveCount(0)
})

test('draws the journey up to the active event, even once its card is closed', async ({ page }) => {
  await lockTimeline(page, 'shallan', 'the-battle-of-thaylen-field')
  await openMap(page)
  await expect.poll(() => countLinePixels(page), { timeout: 30000 }).toBeGreaterThan(300)

  await page.mouse.click(300, 560)
  await expect(page.locator('.event-card')).toHaveCount(0)
  expect(await countLinePixels(page)).toBeGreaterThan(300)

  await page.locator('.journey-panel').getByTitle('Close').click()
  await expect.poll(() => countLinePixels(page), { timeout: 30000 }).toBeLessThan(30)
})

test('does not draw what comes after the active event', async ({ page }) => {
  await lockTimeline(page, 'shallan', 'shallan-becomes-jasnahs-ward')
  await openMap(page)

  await expect(page.locator('.journey-panel')).toBeVisible()
  // Once the camera has reached the event: about 640 for the legs until there, 1680 with the later ones
  await page.waitForTimeout(3000)
  expect(await countLinePixels(page)).toBeLessThan(1000)
})

test('does not draw a journey for a book', async ({ page }) => {
  await lockTimeline(page, 'ob', 'the-battle-of-thaylen-field')
  await openMap(page)

  await expect(page.locator('.event-card')).toBeVisible()
  await expect(page.locator('.journey-panel')).toHaveCount(0)
})

test('skips the events of disabled books', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('filter', JSON.stringify({
    tags: ['wor', 'ob', 'row'],
    separateTags: [],
    latestSeparatedTag: null,
    lockedTag: null
  })))
  await openMap(page, '#/en-US/characters/shallan')
  await page.getByRole('button', { name: 'Show journey' }).click()

  await expect(page.locator('.event-card__name')).toHaveText('Shallan is born')
  await page.getByTitle('Next event').click()
  await expect(page.locator('.event-card__name', { hasText: "Shallan becomes Jasnah's ward" })).toBeVisible()
})

test('only offers a journey to characters with events', async ({ page }) => {
  await openMap(page, '#/en-US/characters/gavilar')
  await expect(page.locator('.details__title')).toHaveText('Gavilar Kholin')
  await expect(page.getByRole('button', { name: 'Show journey' })).toHaveCount(0)

  // Some events are about Odium, but no timeline is
  await page.goto('#/en-US/characters/odium')
  await expect(page.locator('.details__title', { hasText: 'Odium' })).toBeVisible()
  await expect(page.locator('.details__title')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Show journey' })).toHaveCount(0)
})
