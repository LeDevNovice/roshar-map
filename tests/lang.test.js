import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { createI18n } from 'vue-i18n'
import availableLanguages from '@/lang/menu.json'

describe.each(availableLanguages)('$code', ({ code }) => {
  const messages = JSON.parse(readFileSync(`src/lang/${code}.lang.json`, 'utf8'))
  const { t } = createI18n({ legacy: false, locale: code, messages: { [code]: messages } }).global

  test('names both the page and the series in the title', () => {
    expect(t('title', { page: 'Urithiru' })).toMatch(/^Urithiru \| .+/)
  })
})
