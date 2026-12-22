import { test as base, expect } from '@playwright/test'

/**
 * Opens the app and waits until the map is drawn and the timeline has slid in.
 * @param {import('@playwright/test').Page} page - The page to use.
 * @param {string} hash - The route to open.
 */
export async function openMap (page, hash = '#/en-US') {
  await page.goto(`/${hash}`)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 60000 })
  await expect(page.locator('.loading-indicator')).toHaveCount(0)
  await expect(page.locator('.scrubber-enter-active')).toHaveCount(0)
}

export const test = base.extend({
  // For the tests that break something on purpose
  allowErrors: [false, { option: true }],
  // Any error thrown or logged by the page fails the test, even if the interface still looks right
  page: async ({ page, baseURL, allowErrors }, use) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text())
      }
    })
    await page.route(url => !url.href.startsWith(baseURL) && url.protocol.startsWith('http'), route => route.fulfill({ body: '' }))

    await use(page)

    if (!allowErrors) {
      expect(errors).toEqual([])
    }
  }
})

export { expect }
