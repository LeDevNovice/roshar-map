import { describe, expect, test } from 'vitest'
import storedEvents from '@/stores/events.json'
import { buildTimeline, dateAt, offsetOf } from '@/timeline'

const event = (id, ...date) => ({ id, date })

describe('buildTimeline', () => {
  test('sorts the events and leaves the given ones untouched', () => {
    const events = [event('late', 1174, 2), event('early', 1150, 3)]
    const timeline = buildTimeline(events)

    expect(timeline.events.map(({ id, index }) => [id, index])).toEqual([['early', 0], ['late', 1]])
    expect(events).toEqual([event('late', 1174, 2), event('early', 1150, 3)])
  })

  test('never goes back in time', () => {
    const { events, years } = buildTimeline(storedEvents)

    for (const list of [events, years]) {
      for (let i = 1; i < list.length; i++) {
        expect(list[i].offset, list[i].id ?? list[i].year).toBeGreaterThanOrEqual(list[i - 1].offset)
      }
    }
  })

  test('sets events of the same week apart', () => {
    const { events } = buildTimeline([event('first', 1174, 2, 1, 1), event('second', 1174, 2, 1, 2)])

    expect(events[1].offset).toBeGreaterThan(events[0].offset)
  })

  test('shows only the reference years among the older ones', () => {
    const { years } = buildTimeline([event('a', 1155), event('b', 1175)])

    expect(years.find(({ year }) => year === 1150).display).toBe(true)
    expect(years.find(({ year }) => year === 1155).display).toBe(false)
    expect(years.find(({ year }) => year === 1175).display).toBe(true)
  })
})

describe('dateAt', () => {
  test('gives the full date of the event at the position', () => {
    const timeline = buildTimeline([event('a', 1174, 2, 3, 4), { ...event('b', 1175), circa: true }])
    const [a, b] = timeline.events

    expect(dateAt(timeline, a.offset)).toEqual({ date: [1174, 2, 3, 4], circa: false })
    expect(dateAt(timeline, b.offset)).toEqual({ date: [1175], circa: true })
  })

  test('gives the month between the events of a year', () => {
    const timeline = buildTimeline([event('a', 1174, 2), event('b', 1174, 9)])

    expect(dateAt(timeline, offsetOf(timeline, [1174, 5, 5]))).toEqual({ date: [1174, 5], circa: false })
  })

  test('gives the year between two distant years', () => {
    const timeline = buildTimeline([event('a', 1166, 1), event('b', 1174, 1)])
    const { date } = dateAt(timeline, (offsetOf(timeline, [1166]) + offsetOf(timeline, [1174])) / 2)

    expect(date).toHaveLength(1)
    expect(date[0]).toBeGreaterThan(1166)
    expect(date[0]).toBeLessThan(1174)
  })

  test('stays in the year of a single event until the event', () => {
    const timeline = buildTimeline([event('a', 1150, 3, 8, 3), event('b', 1174, 1)])
    const [{ offset }] = timeline.events

    expect(dateAt(timeline, offset - 2).date).toEqual([1150])
    expect(dateAt(timeline, offset + 2).date[0]).toBeGreaterThan(1150)
  })

  test('gives a date at every position and never goes back in time', () => {
    const timeline = buildTimeline(storedEvents)
    let lastYear = -Infinity

    for (let offset = 0; offset <= timeline.events.at(-1).offset; offset++) {
      const { date } = dateAt(timeline, offset)

      expect(date.every(Number.isInteger), offset).toBe(true)
      expect(date[0], offset).toBeGreaterThanOrEqual(lastYear)
      lastYear = date[0]
    }
  })
})

describe('offsetOf', () => {
  test('follows the order of the dates within a year', () => {
    const timeline = buildTimeline([event('a', 1174, 2, 3, 4), event('b', 1174, 9)])
    const offsets = [[1174], [1174, 2, 1, 2], [1174, 2, 5], [1174, 3], [1174, 10, 10, 5]]
      .map(date => offsetOf(timeline, date))

    expect(offsets).toEqual([...offsets].sort((a, b) => a - b))
    expect(new Set(offsets).size).toBe(offsets.length)
  })

  test('places a year without events between its neighbors', () => {
    const timeline = buildTimeline([event('a', 1166, 1), event('b', 1174, 1)])

    expect(offsetOf(timeline, [1170])).toBeCloseTo((offsetOf(timeline, [1166]) + offsetOf(timeline, [1174])) / 2)
  })

  test('goes to the start of a reference year without events, whatever the month', () => {
    const timeline = buildTimeline([event('a', 1174, 1)])

    expect(offsetOf(timeline, [1140, 3])).toBe(offsetOf(timeline, [1140]))
    expect(offsetOf(timeline, [1140, 10, 2, 1])).toBe(offsetOf(timeline, [1140]))
  })

  test('has no position after the last year', () => {
    expect(offsetOf(buildTimeline([event('a', 1174, 1)]), [1175])).toBeUndefined()
  })
})
