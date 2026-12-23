import { expect, openMap, test } from './fixtures'

test('shows the map before its heavy textures are there', async ({ page }) => {
  await page.route(/\/(hq_|shadesmar_|silver_|oathgates_|factions).*\.(dds|webp)$/, () => {})

  await openMap(page)

  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')
})

test('writes the names on the map', async ({ page }) => {
  await openMap(page)

  // "Northern Depths" is written in gold on a sea that is blue everywhere else
  const countGoldPixels = async () => {
    const image = await page.screenshot({ clip: { x: 500, y: 64, width: 200, height: 24 } })
    return await page.evaluate(async (url) => {
      const image = Object.assign(document.createElement('img'), { src: url })
      await image.decode()
      const context = document.createElement('canvas').getContext('2d')
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, image.width, image.height)
      return data.filter((red, i) => i % 4 === 0 && red > data[i + 2]).length
    }, `data:image/png;base64,${image.toString('base64')}`)
  }

  await expect.poll(countGoldPixels, { timeout: 30000 }).toBeGreaterThan(400)
})

test.describe('without a layer texture', () => {
  test.use({ allowErrors: true })

  test('stays usable when a layer cannot be loaded', async ({ page }) => {
    await page.route(/silver_kingdoms/, route => route.abort())
    await openMap(page)

    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByText('Silver Kingdoms').click()
    await page.getByTitle('Next event').click()

    await expect(page.locator('.event-card')).toHaveAttribute('data-id', 'gavilars-assassination')
    await expect(page.locator('.error-screen')).toHaveCount(0)
  })
})
