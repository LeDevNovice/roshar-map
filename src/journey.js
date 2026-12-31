import { compareEvents } from '@/utils'

const MIN_STOP_DISTANCE = 4

/**
 * Finds the stops of a journey, up to an event. What comes after it is never part of the result.
 * @param {object[]} events - The events of the timeline, in the order in which they are read.
 * @param {(event: object) => boolean} isOnJourney - Whether an event belongs to the journey.
 * @param {object} end - The event at which the journey ends for now.
 * @param {boolean} shadesmar - Whether the map shows Shadesmar, of which only the ongoing visit counts.
 * @returns {{x: number, y: number}[]} - The coordinates of the stops, sorted by date.
 */
export function buildJourney (events, isOnJourney, end, shadesmar) {
  const visited = events.slice(0, events.findIndex(({ id }) => id === end.id) + 1)
    // Events without a marker concern the whole world
    .filter(event => event.hideMarker !== true && isOnJourney(event) && compareEvents(event, end) <= 0)
    .sort(compareEvents)

  const isInShadesmar = event => event.shadesmar === true
  const shown = shadesmar
    ? visited.slice(visited.findLastIndex(event => !isInShadesmar(event)) + 1)
    : visited.filter(event => !isInShadesmar(event))

  return shown.reduce((stops, { coordinates: { x, y } }) => {
    const last = stops[stops.length - 1]

    if (last === undefined || Math.hypot(x - last.x, y - last.y) >= MIN_STOP_DISTANCE) {
      stops.push({ x, y })
    }

    return stops
  }, [])
}
