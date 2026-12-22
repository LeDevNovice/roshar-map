import { expect, openMap, test } from './fixtures'

test('changes the language from the menu', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Menu').click()
  await page.getByRole('link', { name: 'Language' }).click()
  await page.getByRole('link', { name: 'Español' }).click()

  await expect(page).toHaveURL(/#\/es-ES$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES')
  await expect(page.locator('.timeline__event[title="Asesinato de Gavilar"]')).toHaveCount(1)
})

test.describe('on the first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('shows the introduction once', async ({ page }) => {
    await openMap(page)
    await page.locator('.changelog__confirm').click()
    await page.locator('.first-visit-window').getByRole('button', { name: 'Dismiss' }).last().click()
    await expect(page.locator('.first-visit-window')).toHaveCount(0)

    await page.reload()
    await openMap(page)
    await expect(page.locator('.first-visit-window')).toHaveCount(0)
    await expect(page.locator('.changelog')).toHaveCount(0)
  })
})

for (const [language, locale] of [['es', 'es-ES'], ['es-MX', 'es-ES'], ['ru-RU', 'ru'], ['tr-TR', 'tr'], ['zh-CN', 'zh']]) {
  test.describe(`with a browser set to ${language}`, () => {
    test.use({ locale: language })

    test(`starts in ${locale}`, async ({ page }) => {
      await page.goto('/')

      await expect(page).toHaveURL(new RegExp(`#/${locale}$`), { timeout: 10000 })
    })
  })
}

test('falls back to English for an unavailable language', async ({ page }) => {
  await page.goto('/#/fr-FR')

  await expect(page).toHaveURL(/#\/en-US$/)
})

test.describe('with a browser set to an unavailable language', () => {
  test.use({ locale: 'fr-FR' })

  test('starts in English', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL(/#\/en-US$/)
  })
})
