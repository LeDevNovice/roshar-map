const fs = require('fs')

// These two are left as they are until it is clear whether they are intended
const UNLISTED_TAGS = ['odium']
const EVENTS_WITH_OTHER_BOOK = ['the-parshendi-discovered']

const entries = Object.fromEntries(['events', 'locations', 'characters', 'misc'].map(type => [type, readJson(`./src/stores/${type}.json`)]))
const allReference = new Set(Object.entries(entries).flatMap(([type, list]) => list.map(entry => `${type}/${entry.id}`)))
const tagCategories = readJson('./src/stores/tags.json')
const allTags = new Set([...tagCategories.flatMap(category => category.tags.map(tag => tag.id)), ...UNLISTED_TAGS])

const { tags: tagNames } = readJson('./src/lang/en-US.lang.json')
const books = tagCategories.find(category => category.id === 'books').tags.map(tag => tag.id)

let errors = false

console.log('Validating the data of the entries')

Object.entries(entries).forEach(([type, list]) => {
  list.forEach((entry) => {
    checkRelated(type, entry)
    checkTags(type, entry)
  })
})
entries.events.forEach(checkBook)

if (errors) {
  console.error('Not all data was valid!')
  process.exit(1)
}

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, 'utf8'))
}

function reportError(message) {
  console.error(message)
  errors = true
}

function checkRelated(type, entry) {
  (entry.related ?? []).filter(link => !allReference.has(link)).forEach((link) => {
    reportError(`Found broken related link ${link} in ${type}/${entry.id}`)
  })
}

function checkTags(type, entry) {
  (entry.tags ?? []).filter(tag => !allTags.has(tag)).forEach((tag) => {
    reportError(`Found unknown tag '${tag}' in ${type}/${entry.id}`)
  })
}

// The tag hides the spoilers of a book, so it has to be the book of the chapter shown to the reader
function checkBook(event) {
  const path = `./translations/en-US/events/${event.id}.md`

  if (EVENTS_WITH_OTHER_BOOK.includes(event.id) || !fs.existsSync(path)) {
    return
  }

  const chapter = fs.readFileSync(path, 'utf8').match(/^\|\s*chapter\s*\|([^|]+)\|\s*$/m)?.[1].trim()

  if (chapter === undefined) {
    return
  }

  const title = chapter.match(/^\*([^*]+)\*/)?.[1]
  const book = books.find(tag => tagNames[tag] === title)

  if (book === undefined) {
    reportError(`Found chapter '${chapter}' without a known book in ${path}`)
  } else if (!event.tags?.includes(book)) {
    reportError(`Found chapter '${chapter}' in ${path}, but events/${event.id} is not tagged with '${book}'`)
  }
}
