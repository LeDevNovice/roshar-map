import { compareEvents, inverseLerp, lerp } from '@/utils'

const DETAIL_CUTOFF_YEAR = 1173
const TIMELINE_YEAR_DISTANCE = 50
const TIMELINE_TIE_DISTANCE = 30
const ANCHOR_YEARS = [-20000, -10000, -5000, -1000, 1, 1000, 1120, 1130, 1140, 1150, 1160, 1165]
const BOOK_EVENT_DISTANCE = 44
const BOOK_DISTANCE = 110

// For each group of interludes, the chapter before it and the number of its last interlude
const INTERLUDES = {
  twok: [[11, 3], [28, 6], [51, 9]],
  wor: [[12, 4], [34, 8], [58, 11], [75, 14]],
  ob: [[32, 3], [57, 6], [87, 11], [113, 14]],
  row: [[19, 3], [43, 6], [72, 9], [97, 12]]
}

/**
 * Lays the events out on the timeline. Offsets are in pixels from its start.
 * @param {object[]} baseEvents - The events.
 * @returns {{events: object[], years: object[]}} - The sorted events with their offset, and the years between them.
 */
export function buildTimeline (baseEvents) {
  const events = [...baseEvents].sort(compareEvents).map((event, index) => ({
    ...event,
    month: (event.date[1] ?? 1) - 1,
    index
  }))

  const groupedEvents = {}

  events.forEach((event) => {
    if (groupedEvents[event.date[0]] === undefined) {
      groupedEvents[event.date[0]] = []
    }

    groupedEvents[event.date[0]].push(event)
  })

  const years = []
  const eventYears = Object.keys(groupedEvents).map(k => Number.parseInt(k)).sort((a, b) => a - b)

  let runningOffset = 0
  ANCHOR_YEARS.forEach((year, index) => {
    if (groupedEvents[year] !== undefined) {
      const yearData = populateYear(year, runningOffset, groupedEvents[year])
      years.push(yearData)
      runningOffset += yearData.size
    } else {
      years.push({ year, display: true, offset: runningOffset, size: 50, singleEvent: true, months: [] })
      runningOffset += 50
    }

    const nextYear = ANCHOR_YEARS[index + 1]
    const distance = nextYear !== undefined ? calculateYearDistance(nextYear, year) : 0
    let localOffset = 0

    eventYears.filter(y => nextYear !== undefined && y > year && y < nextYear).forEach((eventYear) => {
      const yearData = populateYear(
        eventYear,
        runningOffset + localOffset + Math.trunc(distance * inverseLerp(year, nextYear, eventYear)),
        groupedEvents[eventYear]
      )
      yearData.display = false

      years.push(yearData)

      localOffset += yearData.size
    })

    runningOffset += distance + localOffset
  })

  let lastYear = { year: ANCHOR_YEARS[ANCHOR_YEARS.length - 1] }
  eventYears.filter(y => y > lastYear.year).forEach((year) => {
    runningOffset += calculateYearDistance(year, lastYear.year)
    lastYear = populateYear(year, runningOffset, groupedEvents[year])

    years.push(lastYear)
    runningOffset += lastYear.size
  })

  return { events, years }
}

/**
 * Lays the events out in the order in which the books tell them. Those without a chapter come last.
 * @param {object[]} baseEvents - The events.
 * @param {{[id: string]: string | undefined}} chapters - The chapters of the events, such as `*Oathbringer* Ch. 5–7`.
 * @param {{id: string, title: string}[]} bookList - The books, in their order.
 * @returns {{events: object[], books: object[]}} - The sorted events with their offset, and the start of each book.
 */
export function buildBookTimeline (baseEvents, chapters, bookList) {
  const books = []
  let offset = 0

  const events = [...baseEvents].sort(compareEvents)
    .map(event => ({ event, ...parseChapter(chapters[event.id], bookList) }))
    .sort((a, b) => a.book - b.book || a.position - b.position)
    .map(({ event, book, chapter }, index, sorted) => {
      const startsBook = index === 0 || sorted[index - 1].book !== book

      if (index > 0) {
        offset += startsBook ? BOOK_DISTANCE : BOOK_EVENT_DISTANCE
      }

      if (startsBook) {
        books.push({ id: bookList[book]?.id, offset })
      }

      return { ...event, chapter, index, offset }
    })

  return { events, books }
}

/**
 * Finds the date shown at a position of the timeline.
 * @param {{events: object[], years: object[] | undefined}} timeline - The timeline.
 * @param {number} offset - The position.
 * @returns {{date: number[], circa: boolean}} - The date, as precise as the position allows.
 */
export function dateAt ({ events, years }, offset) {
  // The dates between two events only have a meaning when the events are sorted by date
  const event = years === undefined
    ? closestEvent(events, offset)
    : events.find(event => Math.abs(event.offset - offset) <= 1)
  if (event !== undefined) {
    return { date: event.date, circa: event.circa === true }
  }

  let endIndex = years.findIndex(year => year.offset >= offset)
  if (endIndex === -1) {
    endIndex = years.length
  }

  const start = years[Math.max(endIndex - 1, 0)]
  const startEndOffset = start.offset + start.size

  if (!start.singleEvent && offset <= startEndOffset) {
    return { date: [start.year, monthAt(start, offset - start.offset)], circa: false }
  }

  const eventOffset = events.find(event => event.date[0] === start.year)?.offset ?? start.offset
  if (start.singleEvent && offset <= eventOffset) {
    return { date: [start.year], circa: false }
  }

  const end = years[endIndex]
  const lerpOffset = start.singleEvent ? eventOffset : startEndOffset
  const year = Math.trunc(lerp(start.year + 1, end.year, (offset - lerpOffset) / (end.offset - lerpOffset)))

  return { date: [year], circa: false }
}

/**
 * Finds the position of a date on the timeline.
 * @param {{years: object[]}} timeline - The timeline.
 * @param {number[]} date - The date array [year, month, week, day], only the year is required.
 * @returns {number | undefined} - The position, unless the date is after the last year.
 */
export function offsetOf ({ years }, date) {
  const [year, month, week = 1, day = 1] = date
  const endIndex = years.findIndex(y => y.year >= year)

  if (endIndex === -1) {
    return undefined
  }

  const end = years[endIndex]

  if (end.year !== year) {
    const start = years[Math.max(endIndex - 1, 0)]

    return lerp(start.offset, end.offset, inverseLerp(start.year, end.year, year))
  }

  // Reference years without events have no months
  if (month === undefined || end.months.length === 0) {
    return end.offset
  }

  const monthOffset = end.months[month - 1].offset
  const monthEnd = month === 10 ? end.size : end.months[month].offset
  const dayOfMonth = (week - 1) * 5 + day - 1

  return end.offset + monthOffset + dayOfMonth / 50 * (monthEnd - monthOffset)
}

/**
 * Finds the event that is the closest to a position of the timeline.
 * @param {object[]} events - The events of the timeline.
 * @param {number} offset - The position.
 * @returns {object} - The event.
 */
export function closestEvent (events, offset) {
  return events.reduce((a, b) => Math.abs(b.offset - offset) < Math.abs(a.offset - offset) ? b : a)
}

/**
 * Reads where a chapter stands in the books.
 * @param {string | undefined} text - The chapters of an event, of which the first one counts.
 * @param {{id: string, title: string}[]} bookList - The books, in their order.
 * @returns {{book: number, position: number, chapter: string | undefined}} - The indices to sort by, and the number to show.
 */
function parseChapter (text, bookList) {
  const [, title, rest] = text?.match(/^\*([^*]+)\*(.*)$/) ?? []
  const book = bookList.findIndex(book => book.title === title)

  if (book === -1) {
    return { book: bookList.length, position: 0 }
  }

  const [chapter, interlude, number] = rest.match(/(I-)?(\d+)/) ?? []

  if (chapter === undefined) {
    return { book, position: rest.includes('Epilogue') ? Number.MAX_VALUE : 0 }
  }

  if (interlude === undefined) {
    return { book, position: Number(number), chapter }
  }

  const [previousChapter] = INTERLUDES[bookList[book].id]?.find(([, last]) => number <= last) ?? [Number.MAX_SAFE_INTEGER]

  return { book, position: previousChapter + number / 100, chapter }
}

/**
 * Finds the month at a position within a year.
 * @param {object} year - The year.
 * @param {number} localOffset - The position from the start of the year.
 * @returns {number} - The month, starting at 1.
 */
function monthAt (year, localOffset) {
  let endIndex = year.months.findIndex(month => month.offset >= localOffset)
  if (endIndex === -1) {
    endIndex = year.months.length
  }

  const start = year.months[endIndex - 1]
  const end = year.months[endIndex] ?? { month: start.month, offset: year.size }

  return Math.trunc(lerp(start.month, end.month, (localOffset - start.offset) / (end.offset - start.offset))) + 1
}

/**
 * Populates a year object with events.
 * @param {number} year - The year number.
 * @param {number} baseOffset - The base offset for the year.
 * @param {object[]} events - The events for the year.
 * @returns {object} - The populated year object.
 */
function populateYear (year, baseOffset, events) {
  let localOffset = 0

  const eventsPerMonth = {}
  events.forEach((event) => {
    if (eventsPerMonth[event.month] === undefined) {
      eventsPerMonth[event.month] = {}
    }

    const week = (event.date[2] ?? 1) - 1
    if (eventsPerMonth[event.month][week] === undefined) {
      eventsPerMonth[event.month][week] = []
    }

    eventsPerMonth[event.month][week].push(event)
  })

  const months = []

  new Array(10).fill(undefined)
    .map((_, i) => i)
    .forEach((month) => {
      months.push({
        month,
        offset: localOffset,
        display: year >= DETAIL_CUTOFF_YEAR
      })

      const eventGroup = eventsPerMonth[month]
      if (eventGroup !== undefined) {
        const weeks = Object.keys(eventGroup)
        let weekSize = 50
        let emptyWeekSize = 5

        if (weeks.length === 1) {
          const singleWeekEvents = eventGroup[weeks[0]]

          // If some event in the single week actually is precise to it, put it further apart
          if (singleWeekEvents.some(event => event.date[2] !== undefined)) {
            weekSize = 5
          } else {
            weekSize = 0
            emptyWeekSize = 0
          }
        }

        new Array(10).fill(undefined)
          .map((_, i) => i)
          .forEach((week) => {
            const weekEvents = eventGroup[week]

            if (weekEvents !== undefined) {
              eventGroup[week].forEach((event) => {
                event.offset = baseOffset + localOffset

                localOffset += weekEvents.length > 1 ? TIMELINE_TIE_DISTANCE : 0
              })
            }

            localOffset += weekEvents !== undefined ? weekSize : emptyWeekSize
          })
      }

      localOffset += eventGroup !== undefined ? 60 : (year >= DETAIL_CUTOFF_YEAR ? 60 : 5)
    })

  return {
    year,
    display: true,
    offset: baseOffset,
    size: (events.length > 1 ? localOffset : year > ANCHOR_YEARS[ANCHOR_YEARS.length - 1] ? 50 : 30) + 10,
    singleEvent: events.length === 1,
    months
  }
}

/**
 * Calculates the distance between two years in the timeline.
 * @param {number} year - The current year.
 * @param {number} lastYear - The previous year.
 * @returns {number} - The calculated distance.
 */
function calculateYearDistance (year, lastYear) {
  if (year - lastYear >= 100) {
    return 8 * TIMELINE_YEAR_DISTANCE
  }

  if (year - lastYear >= 5) {
    return 2 * TIMELINE_YEAR_DISTANCE
  }

  if (year - lastYear > 1) {
    return (year - lastYear) * TIMELINE_YEAR_DISTANCE
  }

  return 0
}
