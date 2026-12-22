import { expect, openMap, test } from './fixtures'

test('shows the map before its heavy textures are there', async ({ page }) => {
  await page.route(/\/(hq_|shadesmar_|silver_|oathgates_|factions).*\.(dds|webp)$/, () => {})

  await openMap(page)

  await expect(page.locator('.scrubber__indicator-year')).toHaveText('1167.10')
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
