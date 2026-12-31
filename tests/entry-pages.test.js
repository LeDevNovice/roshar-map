import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildEntryPages } from '../build/vite-plugin-entry-pages.mjs'

const template = readFileSync('index.html', 'utf8').replaceAll('%VUE_APP_PUBLIC_URL%', 'https://roshar.test/')

const english = {
  name: 'Map of Roshar',
  title: "{page} {'|'} The Stormlight Archive",
  sharing: { 'global-message': 'Check out the map!' },
  tags: { ob: 'Oathbringer' },
  events: {
    'elhokar-dies': { name: 'Elhokar dies', blurb: 'Killed by Moash.', details: 'Killed by Moash.' },
    creation: { name: 'Creation', blurb: 'Long ago.', details: 'Long ago.' }
  },
  locations: {
    urithiru: {
      name: 'Urithiru',
      details: '> "A quote."\n\n**Urithiru** is a "tower"\nnear #[Azir](locations/azir) & \\[more\\].\n\nSecond paragraph.'
    },
    quote: { name: 'Quote', details: '> Only a quote' }
  },
  characters: { elhokar: { name: 'Elhokar', details: 'He was killed by Moash.' } },
  misc: {}
}
const spanish = {
  ...english,
  name: 'Mapa de Roshar',
  title: "{page} {'|'} El archivo",
  sharing: { 'global-message': '¡Mapa!' },
  events: { 'elhokar-dies': { name: 'Muerte de *Elhokar*', details: '' } }
}
const events = [{ id: 'elhokar-dies', tags: ['elhokar', 'ob'] }, { id: 'creation' }]

let pages
const meta = (route, name) => pages[route].match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))[1]

describe('buildEntryPages', () => {
  beforeAll(() => {
    pages = buildEntryPages(template, { 'en-US': english, 'es-ES': spanish }, events, ['ob'])
  })

  it('describes a location with its first paragraph as plain text', () => {
    const description = 'Urithiru is a &quot;tower&quot; near Azir &amp; [more].'

    for (const name of ['description', 'og:description', 'twitter:description']) {
      expect(meta('en-US/locations/urithiru', name)).toBe(description)
    }
    expect(meta('en-US/locations/quote', 'og:description')).toBe('Check out the map!')
  })

  it('does not tell what happens in events and to characters', () => {
    expect(meta('en-US/events/elhokar-dies', 'og:description')).toBe('Oathbringer – Check out the map!')
    expect(meta('en-US/events/creation', 'og:description')).toBe('Check out the map!')
    expect(meta('en-US/characters/elhokar', 'og:description')).toBe('Check out the map!')
    expect(Object.values(pages).join()).not.toContain('Moash')
  })

  it('names the entry and its address', () => {
    expect(pages['en-US/characters/elhokar']).toContain('<title>Elhokar | The Stormlight Archive</title>')
    expect(meta('en-US/characters/elhokar', 'og:title')).toBe('Elhokar')
    expect(meta('en-US/characters/elhokar', 'twitter:title')).toBe('Elhokar')
    expect(meta('en-US/characters/elhokar', 'og:url')).toBe('https://roshar.test/en-US/characters/elhokar/')
  })

  it('translates the pages and falls back to English', () => {
    const page = pages['es-ES/events/elhokar-dies']

    expect(page).toContain('<html lang="es-ES"')
    expect(page).toContain('<title>Muerte de Elhokar | El archivo</title>')
    expect(meta('es-ES/events/elhokar-dies', 'og:locale')).toBe('es_ES')
    expect(page.match(/og:locale:alternate" content="[^"]*/g).map(match => match.split('"')[2])).toEqual(['en_US', 'ru', 'tr', 'zh'])
    expect(meta('es-ES/events/creation', 'og:title')).toBe('Creation')
  })

  it('has a page for each language', () => {
    expect(pages['es-ES']).toContain('<title>Mapa de Roshar | El archivo</title>')
    expect(meta('es-ES', 'og:title')).toBe('Interactive Map & Timeline of Roshar')
    expect(meta('es-ES', 'og:url')).toBe('https://roshar.test/es-ES/')
  })
})
