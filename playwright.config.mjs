import { readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:10010'
const [, changelogVersion] = readFileSync('src/components/Changelog.vue', 'utf8').match(/VERSION = '(.+)'/)

export default defineConfig({
  testDir: 'e2e',
  // Every test draws the map with software WebGL, which takes several seconds on a CI machine
  timeout: 120000,
  expect: { timeout: 20000 },
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'en-US',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    },
    // A returning visitor, so that the first visit and changelog windows do not cover the map
    storageState: {
      cookies: [],
      origins: [{
        origin: baseURL,
        localStorage: [
          { name: 'tutorialDone', value: 'true' },
          { name: 'changelogVersion', value: changelogVersion }
        ]
      }]
    }
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }
    },
    {
      name: 'mobile',
      grep: /@mobile/,
      use: { ...devices['Pixel 7'], deviceScaleFactor: 1 }
    }
  ],
  webServer: {
    command: 'yarn preview --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI
  }
})
