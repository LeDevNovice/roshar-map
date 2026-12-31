import { expect, openMap, test } from './fixtures'

test('starts when no other site can be reached', async ({ page, baseURL }) => {
  await page.route(url => !url.href.startsWith(baseURL) && url.protocol.startsWith('http'), route => route.abort())

  await openMap(page, '/ru')

  await expect(page.getByTitle('Меню')).toBeVisible()
})

test('changes the language from the menu', async ({ page }) => {
  await openMap(page)

  await page.getByTitle('Menu').click()
  await page.getByRole('link', { name: 'Language' }).click()
  await page.getByRole('link', { name: 'Español' }).click()

  await expect(page).toHaveURL('/es-ES')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES')
  await expect(page.locator('.timeline__event[title="Asesinato de Gavilar"]')).toHaveCount(1)
})

test.describe('on the first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('shows the introduction once', async ({ page }) => {
    await openMap(page)
    await expect(page.locator('.first-visit-window')).toBeVisible()
    await expect(page.locator('.changelog')).toHaveCount(0)
    await page.locator('.first-visit-window').getByRole('button', { name: 'Dismiss' }).last().click()
    await expect(page.locator('.first-visit-window')).toHaveCount(0)

    await page.reload()
    await openMap(page)
    await expect(page.locator('.first-visit-window')).toHaveCount(0)
    await expect(page.locator('.changelog')).toHaveCount(0)
  })

  test('hides the events of the books that are not read yet', async ({ page }) => {
    await openMap(page)
    const event = page.locator('.timeline__event[title="Taravangian Ascends"]')
    await expect(event).toBeEnabled()

    const book = page.locator('.first-visit-window').getByLabel('Rhythm of War')
    await book.press('Space')
    await expect(event).toBeDisabled()
    await book.press('Space')
    await expect(event).toBeEnabled()
    await book.press('Space')
    await expect(book).not.toBeChecked()
    await expect(event).toBeDisabled()

    await page.locator('.first-visit-window').getByRole('button', { name: 'Dismiss' }).last().click()
    await page.reload()
    await openMap(page)
    await expect(event).toBeDisabled()
  })

  test('shows all the books on a small screen @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 553 })
    await openMap(page)

    const lastBook = page.locator('.first-visit-window').getByText('Rhythm of War', { exact: true }).last()
    await expect(lastBook).toBeInViewport({ ratio: 1 })
    await lastBook.click()
    await expect(page.getByLabel('Rhythm of War')).not.toBeChecked()

    await page.locator('.first-visit-window').getByRole('button', { name: 'Show hints' }).click()
    await expect(page.locator('.first-visit-window')).toHaveCount(0)
  })
})

for (const [visitor, name, value] of [['has never seen it', 'tutorialDone', 'true'], ['has only seen an older one', 'changelogVersion', 'older']]) {
  test.describe(`for a returning visitor who ${visitor}`, () => {
    test.use({
      storageState: ({ baseURL }, use) => use({ cookies: [], origins: [{ origin: baseURL, localStorage: [{ name, value }] }] })
    })

    test('shows the changelog once', async ({ page }) => {
      await openMap(page)
      await page.locator('.changelog__confirm').click()
      await expect(page.locator('.changelog')).toHaveCount(0)

      await page.reload()
      await openMap(page)
      await expect(page.locator('.changelog')).toHaveCount(0)
    })
  })
}

for (const [language, locale] of [['es', 'es-ES'], ['es-MX', 'es-ES'], ['ru-RU', 'ru'], ['tr-TR', 'tr'], ['zh-CN', 'zh']]) {
  test.describe(`with a browser set to ${language}`, () => {
    test.use({ locale: language })

    test(`starts in ${locale}`, async ({ page }) => {
      await page.goto('/')

      await expect(page).toHaveURL(`/${locale}`, { timeout: 10000 })
    })
  })
}

test('falls back to English for an unavailable language', async ({ page }) => {
  await page.goto('/fr-FR')

  await expect(page).toHaveURL('/en-US')
})

test.describe('with a browser set to an unavailable language', () => {
  test.use({ locale: 'fr-FR' })

  test('starts in English', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL('/en-US')
  })
})

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })

  test('does not download the languages that are not in use and the pages of the entries', async ({ page }) => {
    await page.goto('/en-US')

    const files = await page.evaluate(`navigator.serviceWorker.ready
      .then(() => caches.keys())
      .then(names => Promise.all(names.map(name => caches.open(name).then(cache => cache.keys()))))
      .then(requests => requests.flat().map(({ url }) => url))`)

    expect(files.filter(file => file.includes('/assets/main-'))).not.toHaveLength(0)
    expect(files.filter(file => /\.lang-|search-index|\/(events|locations|characters|misc)\//.test(file))).toEqual([])
  })
})
