import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import baseEvents from '@/stores/events.json'
import baseLocations from '@/stores/locations.json'
import baseCharacters from '@/stores/characters.json'
import baseMisc from '@/stores/misc.json'
import tagCategories from '@/stores/tags.json'
import messages from '@generated/lang/en-US.lang.json'
import { useSettingsStore } from '@/stores/settings'
import { buildBookTimeline, buildTimeline } from '@/timeline'

const dateTimeline = buildTimeline(baseEvents)

const mappings = {}

mappings.events = dateTimeline.events.reduce((acc, event) => {
  acc[event.id] = { type: 'events', ...event }

  return acc
}, {})

mappings.locations = baseLocations.reduce((acc, location) => {
  acc[location.id] = { type: 'locations', ...location }

  return acc
}, {})

mappings.characters = baseCharacters.reduce((acc, character) => {
  acc[character.id] = { type: 'characters', ...character }

  return acc
}, {})

mappings.misc = baseMisc.reduce((acc, entry) => {
  acc[entry.id] = { type: 'misc', ...entry }

  return acc
}, {})

mappings.tags = tagCategories.reduce((acc, category) => {
  category.tags.forEach((tag) => {
    acc[tag.id] = tag
  })

  return acc
}, {})

const bookTags = tagCategories.find(category => category.id === 'books').tags.map(tag => tag.id)
const bookTimeline = buildBookTimeline(
  baseEvents,
  Object.fromEntries(baseEvents.map(({ id }) => [id, messages.events[id]?.chapter])),
  bookTags.map(id => ({ id, title: messages.tags[id] }))
)

const locationsByMapId = Object.values(mappings.locations).filter(location => location.mapId !== undefined).reduce((acc, location) => {
  acc[location.mapId] = location

  return acc
}, {})

/**
 * Main Pinia store for the application.
 */
export const useMainStore = defineStore('main', {
  /**
   * State of the store.
   * @returns {object} - The initial state.
   */
  state: () => ({
    locationsByMapId: markRaw(locationsByMapId),
    mappings: markRaw(mappings),
    activeEvent: null,
    activeEventId: null,
    // Entries of disabled books, given as `type/id`: the one waiting for a confirmation and the confirmed ones
    blockedEntry: null,
    confirmedEntries: [],
    filter: {
      tags: [],
      separateTags: [],
      latestSeparatedTag: null,
      lockedTag: null
    },
    layersActive: {
      shadesmar: false,
      graticule: false,
      silverKingdoms: false,
      oathgates: false
    }
  }),
  getters: {
    /**
     * The timeline in the order chosen in the settings.
     * @returns {{events: object[], years: object[] | undefined, books: object[] | undefined}} - The timeline.
     */
    timeline () {
      return markRaw(useSettingsStore().timelineOrder === 'book' ? bookTimeline : dateTimeline)
    },
    /**
     * The character whose journey the map shows, that is the one to which the navigation is locked.
     * @param {object} state - The store state.
     * @returns {string | null} - The tag of the character.
     */
    journeyTag (state) {
      return state.mappings.characters[state.filter.lockedTag] !== undefined ? state.filter.lockedTag : null
    },
    /**
     * Checks if a character has a journey to show.
     * @param {object} state - The store state.
     * @returns {(tag: string) => boolean} - Function to check a character.
     */
    hasJourney (state) {
      return (tag) => {
        return state.mappings.tags[tag] !== undefined && dateTimeline.events.some(({ hideMarker, tags = [] }) => {
          return hideMarker !== true && tags.includes(tag) && !tags.some(t => t !== tag && state.filter.tags.includes(t))
        })
      }
    },
    /**
     * Checks if an event is included in navigation based on filters.
     * @param {object} state - The store state.
     * @returns {(event: object) => boolean} - Function to check if event is included.
     */
    isIncludedInNavigation (state) {
      return (event) => {
        return !this.isDisabled(event) && (state.filter.lockedTag === null || (event.tags !== undefined && event.tags.includes(state.filter.lockedTag)))
      }
    },
    /**
     * Checks if an event is disabled by filters.
     * @param {object} state - The store state.
     * @returns {(event: object) => boolean} - Function to check if event is disabled.
     */
    isDisabled (state) {
      return (event) => {
        return state.filter.tags.some(t => event.tags !== undefined && event.tags.includes(t))
      }
    },
    /**
     * Checks if an entry belongs to a book disabled by filters.
     * @param {object} state - The store state.
     * @returns {(entry: string) => boolean} - Function to check an entry given as `type/id`.
     */
    isInDisabledBook (state) {
      return (entry) => {
        const [type, id] = entry.split('/', 2)
        const tags = state.mappings[type][id]?.tags ?? []

        return tags.some(t => bookTags.includes(t) && state.filter.tags.includes(t))
      }
    }
  },
  actions: {
    /**
     * Selects an event.
     * @param {object} event - The event to select.
     */
    selectEvent (event) {
      this.activeEvent = event
      this.activeEventId = event.id
    },
    /**
     * Unselects the current event.
     */
    unselectEvent () {
      this.activeEvent = null
      this.activeEventId = null
    },
    /**
     * Updates the filter state.
     * @param {object} filter - The new filter state.
     */
    updateFilter (filter) {
      this.filter = filter
    },
    /**
     * Enables a tag filter (removes it from disabled tags).
     * @param {string} tag - The tag to enable.
     */
    enableTag (tag) {
      const index = this.filter.tags.indexOf(tag)

      if (index !== -1) {
        this.filter.tags.splice(index, 1)
      }

      this.disableTagSeparation(tag)
    },
    /**
     * Disables a tag filter (adds it to disabled tags).
     * @param {string} tag - The tag to disable.
     */
    disableTag (tag) {
      if (!this.filter.tags.includes(tag)) {
        this.filter.tags.push(tag)
      }

      this.disableTagSeparation(tag)
    },
    /**
     * Enables tag separation.
     * @param {string} tag - The tag to separate.
     */
    enableTagSeparation (tag) {
      this.enableTag(tag)

      if (!this.filter.separateTags.includes(tag)) {
        this.filter.separateTags.push(tag)
      }

      this.filter.latestSeparatedTag = tag
    },
    /**
     * Disables tag separation.
     * @param {string} tag - The tag to stop separating.
     */
    disableTagSeparation (tag) {
      const index = this.filter.separateTags.indexOf(tag)

      if (index !== -1) {
        this.filter.separateTags.splice(index, 1)
      }

      this.filter.latestSeparatedTag = null

      if (this.filter.lockedTag === tag) {
        this.unlockTag()
      }
    },
    /**
     * Updates the separated tags list.
     * @param {string[]} tags - The list of tags.
     */
    updateSeparateTags (tags) {
      this.filter.separateTags = tags
    },
    /**
     * Toggles a map layer.
     * @param {object} payload - The payload.
     * @param {string} payload.layer - The layer name.
     * @param {boolean} payload.value - The new value.
     */
    toggleLayer ({ layer, value }) {
      this.layersActive[layer] = value
    },
    /**
     * Locks a tag.
     * @param {string} tag - The tag to lock.
     */
    lockTag (tag) {
      this.filter.lockedTag = tag
    },
    /**
     * Unlocks the currently locked tag.
     */
    unlockTag () {
      this.filter.lockedTag = null
    },
    /**
     * Shows the journey of a character, from its start.
     * @param {string} tag - The tag of the character.
     */
    showJourney (tag) {
      this.enableTagSeparation(tag)
      // Otherwise the timeline scrolls to the first event of the character, even if its book is disabled
      this.filter.latestSeparatedTag = null
      this.lockTag(tag)
      this.selectEvent(this.timeline.events.find(event => this.isIncludedInNavigation(event)))
    }
  },
  persist: [
    {
      pick: ['filter'],
      key: 'filter',
      serializer: {
        serialize: (state) => JSON.stringify(state.filter),
        deserialize: (value) => ({ filter: JSON.parse(value) })
      }
    },
    {
      pick: ['layersActive'],
      key: 'layersActive',
      serializer: {
        serialize: (state) => JSON.stringify(state.layersActive),
        deserialize: (value) => ({ layersActive: JSON.parse(value) })
      }
    },
    {
      pick: ['activeEventId'],
      key: 'activeEvent',
      serializer: {
        serialize: (state) => state.activeEventId ?? '',
        deserialize: (value) => ({ activeEventId: value || null })
      },
      afterHydrate: (ctx) => {
        if (ctx.store.activeEventId) {
          ctx.store.activeEvent = ctx.store.mappings.events[ctx.store.activeEventId] ?? null
        }
      }
    }
  ]
})

