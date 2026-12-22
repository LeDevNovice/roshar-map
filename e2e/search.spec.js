import { expect, openMap, test } from './fixtures'

test('finds an entry and opens it @mobile', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Search', { exact: true }).click()
  await page.getByPlaceholder('Search...').fill('urithiru')
  await page.locator('.search-result', { has: page.getByText('Urithiru', { exact: true }) }).first().click()

  await expect(page).toHaveURL(/#\/en-US\/locations\/urithiru$/)
  await expect(page.locator('.details__title')).toHaveText('Urithiru')
})

test('says so when nothing matches', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Search', { exact: true }).click()
  await page.getByPlaceholder('Search...').fill('qqqqqq')

  await expect(page.getByText(/couldn't find anything/)).toBeVisible()
})
