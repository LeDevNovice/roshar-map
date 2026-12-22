import { expect, openMap, test } from './fixtures'

const COUNT_DRAWS = `
  window.draws = 0
  const { drawElements } = WebGL2RenderingContext.prototype
  WebGL2RenderingContext.prototype.drawElements = function (...args) {
    window.draws++
    return drawElements.apply(this, args)
  }
`

const drawsDuring = async (page, duration) => {
  const before = await page.evaluate('window.draws')
  await page.waitForTimeout(duration)
  return await page.evaluate('window.draws') - before
}

test('draws the map only when something changes', async ({ page }) => {
  await page.addInitScript({ content: COUNT_DRAWS })
  await openMap(page, '#/en-US/locations/urithiru')
  await page.locator('.details').getByTitle('Close').click()
  await expect(page.locator('.details')).toHaveCount(0)

  await expect.poll(() => drawsDuring(page, 1000), { timeout: 40000 }).toBe(0)

  // Hovering Marat highlights its name
  await page.mouse.move(590, 500)
  await expect.poll(() => drawsDuring(page, 200)).toBeGreaterThan(0)
  await expect.poll(() => drawsDuring(page, 1000), { timeout: 40000 }).toBe(0)

  // The marker of an event never stops glowing
  await page.getByTitle('Next event').click()
  await expect(page.locator('.event-card')).toBeVisible()
  await page.waitForTimeout(5000)
  expect(await drawsDuring(page, 1000)).toBeGreaterThan(0)
})
