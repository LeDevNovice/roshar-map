import { describe, expect, it } from 'vitest'
import { buildJourney } from '@/journey'

const event = (id, date, x, extra = {}) => ({ id, date: [date], coordinates: { x, y: 0 }, ...extra })
const xs = (events, end, { isOnJourney = () => true, shadesmar = false } = {}) => {
  return buildJourney(events, isOnJourney, events.find(({ id }) => id === end), shadesmar).map(({ x }) => x)
}

describe('buildJourney', () => {
  it('stops at the active event', () => {
    const events = [event('a', 1, 10), event('b', 2, 20), event('c', 3, 30)]

    expect(xs(events, 'a')).toEqual([10])
    expect(xs(events, 'b')).toEqual([10, 20])
  })

  it('stops at an active event that is not part of the journey', () => {
    const events = [event('a', 1, 10), event('b', 2, 20), event('c', 3, 30)]

    expect(xs(events, 'b', { isOnJourney: ({ id }) => id !== 'b' })).toEqual([10])
  })

  it('leaves out events that do not happen at a place', () => {
    const events = [event('a', 1, 10), event('b', 2, 512, { hideMarker: true }), event('c', 3, 30)]

    expect(xs(events, 'c')).toEqual([10, 30])
  })

  it('counts consecutive events at the same place as one stop', () => {
    const events = [event('a', 1, 10), event('b', 2, 13), event('c', 3, 30), event('d', 4, 10)]

    expect(xs(events, 'd')).toEqual([10, 30, 10])
  })

  it('only shows the ongoing visit of Shadesmar', () => {
    const events = [
      event('a', 1, 10),
      event('b', 2, 20, { shadesmar: true }),
      event('c', 3, 30),
      event('d', 4, 40, { shadesmar: true }),
      event('e', 5, 50, { shadesmar: true })
    ]

    expect(xs(events, 'e', { shadesmar: true })).toEqual([40, 50])
    expect(xs(events, 'e')).toEqual([10, 30])
    expect(xs(events, 'c', { shadesmar: true })).toEqual([])
  })

  it('goes by date in the order of the books, without the events that have not been told yet', () => {
    const events = [event('present', 10, 10), event('flashback', 1, 20), event('later', 11, 30), event('untold flashback', 2, 40)]

    expect(xs(events, 'later')).toEqual([20, 10, 30])
    expect(xs(events, 'flashback')).toEqual([20])
  })
})
