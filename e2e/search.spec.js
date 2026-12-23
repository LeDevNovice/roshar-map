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

test('leaves out the events of a disabled book', async ({ page }) => {
  await openMap(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.locator('.settings__tag-list li', { hasText: 'Rhythm of War' }).getByTitle('Disable').click()
  await page.locator('.settings__tag-list li', { hasText: 'Szeth' }).getByTitle('Disable').click()
  await page.locator('.settings').getByTitle('Close').click()

  await page.getByTitle('Search', { exact: true }).click()
  await page.getByPlaceholder('Search...').fill('taravangian')
  await expect(page.locator('.search-result', { has: page.getByText('Taravangian', { exact: true }) })).toBeVisible()
  await expect(page.locator('.search-result', { hasText: 'Taravangian Ascends' })).toHaveCount(0)

  // Only the books are spoiler filters, the other tags just make room on the timeline
  await page.getByPlaceholder('Search...').fill('gavilar assassination')
  await expect(page.locator('.search-result', { hasText: "Gavilar's assassination" })).toBeVisible()
})
