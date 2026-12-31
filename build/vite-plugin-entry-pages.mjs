import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// CJS deps
const markdown = require('simple-markdown')

const ENTRY_TYPES = ['events', 'locations', 'characters', 'misc']

function readJson(...segments) {
  return JSON.parse(fs.readFileSync(path.join(...segments), 'utf8'))
}

function toText(node) {
  if (Array.isArray(node)) return node.map(toText).join('')
  if (typeof node === 'string') return node
  return node.content === undefined ? ' ' : toText(node.content)
}

function parse(text) {
  // Links to other entries are marked with a hash
  return markdown.defaultBlockParse(text.replaceAll('#[', '['))
}

function getFirstParagraph(text) {
  const paragraph = parse(text).find(({ type }) => type === 'paragraph')
  return paragraph && toText(paragraph).replace(/\s+/g, ' ').trim()
}

/**
 * Describes an entry without telling the story: only locations show their text, events name their book instead.
 */
function describe(type, entry, book, messages) {
  const message = messages.sharing['global-message']

  if (type === 'locations') return getFirstParagraph(entry.details) ?? message
  return book === undefined ? message : `${messages.tags[book]} – ${message}`
}

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
}

function setMeta(html, name, content) {
  return html.replace(
    new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*`),
    (match, start) => start + escapeHtml(content)
  )
}

function buildPage(template, lang, route, pageName, messages) {
  const locale = lang.replace('-', '_')
  // The bar of the title is escaped for vue-i18n
  const title = messages.title.replace("{'|'}", '|').replace('{page}', () => pageName)
  const html = template
    .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/<title>[^<]*/, () => `<title>${escapeHtml(title)}`)
    .replace(/(<meta property="og:url" content="[^"]*)/, `$1${route}/`)
    .replace(`<meta property="og:locale:alternate" content="${locale}"`, '<meta property="og:locale:alternate" content="en_US"')

  return setMeta(html, 'og:locale', locale)
}

/**
 * Builds the page of every entry in every language, so that links to them show their own preview.
 * @param {string} template - The page of the app.
 * @param {object} languages - The messages by language.
 * @param {object[]} events - The events.
 * @param {string[]} bookTags - The tags of the books.
 * @returns {object} - The pages by route.
 */
export function buildEntryPages(template, languages, events, bookTags) {
  const books = Object.fromEntries(events.map(({ id, tags }) => [id, tags?.find(tag => bookTags.includes(tag))]))
  const pages = {}

  Object.entries(languages).forEach(([lang, messages]) => {
    pages[lang] = buildPage(template, lang, lang, messages.name, messages)

    ENTRY_TYPES.forEach((type) => {
      Object.entries(languages['en-US'][type]).forEach(([id, fallback]) => {
        const entry = messages[type]?.[id] ?? fallback
        const route = `${lang}/${type}/${id}`
        const name = toText(parse(entry.name)).trim()
        const description = describe(type, entry, type === 'events' ? books[id] : undefined, messages)

        pages[route] = Object.entries({
          description,
          'og:title': name,
          'og:description': description,
          'twitter:title': name,
          'twitter:description': description
        }).reduce(
          (html, [key, content]) => setMeta(html, key, content),
          buildPage(template, lang, route, name, messages)
        )
      })
    })
  })

  return pages
}

export function entryPagesPlugin() {
  let config

  return {
    name: 'roshar-map:entry-pages',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    writeBundle() {
      const outDir = path.resolve(config.root, config.build.outDir)
      const template = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
      const languages = Object.fromEntries(readJson(config.root, 'src/lang/menu.json').map(
        ({ code }) => [code, readJson(config.root, `build/generated/lang/${code}.lang.json`)]
      ))
      const events = readJson(config.root, 'src/stores/events.json')
      const bookTags = readJson(config.root, 'src/stores/tags.json').find(({ id }) => id === 'books').tags.map(({ id }) => id)

      Object.entries(buildEntryPages(template, languages, events, bookTags)).forEach(([route, html]) => {
        fs.mkdirSync(path.join(outDir, route), { recursive: true })
        fs.writeFileSync(path.join(outDir, route, 'index.html'), html)
      })

      // GitHub Pages shows this page for every other address, the app then handles it
      fs.writeFileSync(path.join(outDir, '404.html'), template)
    }
  }
}
