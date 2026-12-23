import { expect, openMap, test } from './fixtures'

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
