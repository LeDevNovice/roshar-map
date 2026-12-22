import { expect, openMap, test } from './fixtures'

test('keeps the active layers after a reload', async ({ page }) => {
  await openMap(page)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByText('Oathgate Locations').click()
  await expect(page.getByLabel('Oathgate Locations')).toBeChecked()

  await page.reload()
  await openMap(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByLabel('Oathgate Locations')).toBeChecked()
  await expect(page.getByLabel('Silver Kingdoms')).not.toBeChecked()
})

test('leaves out the events of a disabled tag', async ({ page }) => {
  await openMap(page)
  const event = page.locator('.timeline__event[title="Gavilar\'s assassination"]')
  await expect(event).toBeEnabled()

  await page.getByRole('button', { name: 'Settings' }).click()
  const tag = page.locator('.settings__tag-list li', { hasText: 'Szeth' })
  await tag.getByTitle('Disable').click()
  await expect(event).toBeDisabled()

  await tag.getByTitle('Enable').click()
  await expect(event).toBeEnabled()
})
