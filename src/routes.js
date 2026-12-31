import { createRouter, createWebHistory } from 'vue-router'
import { i18n, loadLanguageAsync } from '@/i18n'
import { useMainStore } from '@/stores/main'
import Map from '@/components/map/Map.vue'
import availableLanguages from '@/lang/menu.json'
import { findLocale } from '@/utils'

const EmptyComponent = {
  render: () => null
}

const detailRoutes = ['events', 'locations', 'characters', 'misc']

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      name: 'root',
      path: '/:locale',
      component: Map,
      children: detailRoutes.map(name => ({
        name,
        path: `${name}/:id`,
        component: EmptyComponent,
        meta: {
          details: true
        },
        beforeEnter (to, from, next) {
          const store = useMainStore()
          const entry = store.mappings[name][to.params.id]

          if (to.params.id === undefined || entry === undefined) {
            next(false)
            return
          }

          next()
        }
      }))
    }
  ]
})

// Links shared before the entries had their own page
router.beforeEach((to, from, next) => {
  if (!to.hash.startsWith('#/')) {
    next()
    return
  }

  // The guard below would keep the warning after a redirect
  useMainStore().blockedEntry = null
  next({ path: to.hash.substring(1), replace: true })
})

// Before anything else, so that a link to an entry of a disabled book changes neither the language nor the title
router.beforeEach((to, from, next) => {
  const store = useMainStore()
  const entry = `${to.name}/${to.params.id}`

  if (!to.meta.details || store.confirmedEntries.includes(entry) || !store.isInDisabledBook(entry)) {
    // The redirect below keeps the warning
    if (to.redirectedFrom === undefined) {
      store.blockedEntry = null
    }

    next()
    return
  }

  store.blockedEntry = entry

  if (from.matched.length > 0) {
    next(false)
    return
  }

  // The last active event is restored when the page loads
  if (store.activeEventId === to.params.id) {
    store.unselectEvent()
  }

  next({ name: 'root', params: { locale: to.params.locale }, replace: true })
})

router.beforeEach(async (to, from, next) => {
  const locale = to.params.locale

  if (locale === undefined) {
    const userLocale = navigator.languages !== undefined ? navigator.languages[0] : navigator.language
    next(`/${findLocale(userLocale, availableLanguages.map(({ code }) => code)) ?? 'en-US'}`)
    return
  }

  try {
    await loadLanguageAsync(locale, locale)
  } catch {
    next({ name: to.name, params: { ...to.params, locale: 'en-US' }, replace: true })
    return
  }

  next()
})

router.afterEach((to, from, failure) => {
  if (failure) {
    return
  }

  const oldLocale = from.params.locale
  const newLocale = to.params.locale

  if (oldLocale !== undefined) {
    const oldTextureLocale = i18n.global.getLocaleMessage(oldLocale)?.['texture-locale']
    const newTextureLocale = i18n.global.getLocaleMessage(newLocale)?.['texture-locale']

    if (oldTextureLocale !== newTextureLocale) {
      location.reload()
    }
  }
})

router.afterEach((to, from, failure) => {
  if (failure) {
    return
  }

  let pageName = i18n.global.t('name')

  if (to.name !== 'root') {
    pageName = i18n.global.t(`${to.name}.${to.params.id}.name`)
  }

  document.querySelector('title').innerHTML = i18n.global.t('title', { page: pageName })
})

// The event is selected once the route has changed, otherwise App would take it for an event picked
// on the timeline and close the entry
router.afterEach((to, from, failure) => {
  if (failure || !to.meta.details) {
    return
  }

  const store = useMainStore()
  const entry = store.mappings[to.name][to.params.id]

  if (to.name === 'events' && entry !== undefined) {
    store.selectEvent(entry)
  } else {
    store.unselectEvent()
  }
})

/**
 * The Vue Router instance.
 */
export { router }
