<template>
  <div class="first-visit-window">
    <button
      class="first-visit-window__close"
      :title="$t('ui.dismiss')"
      @click="dismiss"
    >
      <VueFeather type="x" />
    </button>
    <div class="first-visit-window__content">
      <div class="first-visit-window__icon" />
      <Markdown :content="$t('ui.first-visit.spoilers')">
        <template #prefix>
          <p class="first-visit-window__heading">
            {{ $t('ui.first-visit.heading') }}
          </p>
        </template>
      </Markdown>
      <fieldset class="first-visit-window__books">
        <Markdown
          tag="legend"
          :content="$t('ui.first-visit.books')"
          inline
        />
        <label
          v-for="book in books"
          :key="book.id"
          class="first-visit-window__book"
        >
          <input
            type="checkbox"
            :checked="!store.filter.tags.includes(book.id)"
            @change="$event.target.checked ? store.enableTag(book.id) : store.disableTag(book.id)"
          >
          <span class="first-visit-window__book-check" />
          {{ $t(`tags.${book.id}`) }}
        </label>
        <Markdown :content="$t('ui.first-visit.books-note')" />
      </fieldset>
      <Markdown
        class="first-visit-window__help"
        :content="$t('ui.first-visit.intro')"
      />
    </div>
    <div class="first-visit-window__buttons">
      <button @click="dismiss">
        {{ $t('ui.dismiss') }}
      </button>
      <button @click="explainDates">
        {{ $t('ui.first-visit.calendar') }}
      </button>
      <button @click="startTutorial">
        {{ $t('ui.first-visit.tutorial') }}
      </button>
    </div>
  </div>
</template>

<script>
import VueFeather from 'vue-feather'
import Markdown from '@/components/Markdown.vue'
import { useMainStore } from '@/stores/main'
import { useSettingsStore } from '@/stores/settings'
import tagCategories from '@/stores/tags.json'

export default {
  name: 'FirstVisitWindow',
  components: { Markdown, VueFeather },
  emits: ['close', 'open-tutorial'],
  setup () {
    const store = useMainStore()
    const settings = useSettingsStore()
    const books = tagCategories.find(category => category.id === 'books').tags
    return { store, settings, books }
  },
  methods: {
    dismiss () {
      window.localStorage.tutorialDone = 'true'
      this.$emit('close')
    },
    explainDates () {
      this.settings.openCalendarGuide()
      if (this.$gtag) {
        this.$gtag.event('first_visit_done', { event_category: 'engagement', event_label: 'calendar_guide' })
        this.$gtag.pageview({ page_title: 'Calendar Guide', page_path: '/calendar-guide', page_location: '' })
      }
    },
    startTutorial () {
      window.localStorage.tutorialStarted = 'true'
      this.$emit('open-tutorial')
      this.$emit('close')
      if (this.$gtag) {
        this.$gtag.event('first_visit_done', { event_category: 'engagement', event_label: 'tutorial' })
      }
    }
  }
}
</script>

<style lang="scss">
.first-visit-window {
  position: fixed;
  top: 2rem;
  left: 2rem;
  right: 2rem;
  z-index: 60;
  margin: 0;
  padding: 1rem;
  font-size: 14px;
  filter: drop-shadow(0 0.5rem 1rem rgba(0, 0, 0, 0.5));
  display: flex;
  flex-direction: column;
  max-width: 350px;
  max-height: calc(100% - 6rem);

  @media (max-width: 640px) {
    top: 6rem;
    max-height: calc(100% - 9rem);
  }

  &-enter-active {
    transition: all 0.5s ease-out;
    transition-delay: 1.5s;
  }

  &-leave-active {
    transition: all 0.3s ease-in;
  }

  &-enter-from, &-leave-to {
    opacity: 0;
    transform: translateY(-50px);
  }

  &-enter-to, &-leave-from {
    opacity: 1;
    transform: translateY(0);
  }

  &:before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 0;
    background: #F5ECDA url(../assets/paper.png);
    clip-path: polygon(0.5rem 0, calc(100% - 0.5rem) 0, 100% 0.5rem, 100% calc(100% - 0.5rem), calc(100% - 0.5rem) 100%, 0.5rem 100%, 0 calc(100% - 0.5rem), 0 0.5rem);
  }

  &__content {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    grid-column-gap: 0.5rem;
    margin: 0 -0.25rem;
    padding: 0 0.25rem;
    overflow-y: auto;
  }

  &__icon {
    width: 64px;
    height: 64px;
    background-color: #0f3562;
    mask-image: url('../assets/logos/knight-radiant-ancient.svg');
    mask-size: 100% 100%;
    -webkit-mask-image: url('../assets/logos/knight-radiant-ancient.svg');
    -webkit-mask-size: 100% 100%;
  }

  &__heading {
    margin: 0;
    font-size: 1.5em;
    font-weight: bold;
    font-variant: small-caps;
  }

  &__books, &__help {
    grid-column: 1 / span 2;
  }

  &__books {
    margin: 0;
    padding: 0;
    border: none;

    legend {
      padding: 1em 0;
    }
  }

  &__book {
    display: flex;
    align-items: center;
    min-height: 30px;
    cursor: pointer;

    input {
      position: absolute;
      opacity: 0;
    }

    input:focus-visible + &-check {
      outline: 2px solid #0F3562;
      outline-offset: 2px;
    }

    &-check {
      width: 1rem;
      height: 1rem;
      background: color.adjust(#F5ECDA, $lightness: -30%);
      padding: 0.25rem;
      box-sizing: border-box;
      margin-inline-end: 0.5rem;

      &:after {
        display: block;
        content: '';
        width: 100%;
        height: 100%;
        background: #0a3972;
        transform: rotate(45deg) scale(0);
        transition: transform 0.2s ease-in-out;
      }
    }

    input:checked + &-check:after {
      transform: rotate(45deg) scale(1);
    }
  }

  &__buttons {
    text-align: center;
    position: relative;
    z-index: 1;

    button {
      display: inline-block;
      color: inherit;
      text-decoration: none;
      transition: all 0.2s ease-in-out;
      font-size: 1em;
      appearance: none;
      outline: none;
      box-sizing: border-box;
      border: none;
      background-color: transparent;
      background-image: linear-gradient(0deg, #0f3562 0%, #0f3562 100%);
      background-repeat: no-repeat;
      background-size: 100% 0.1em;
      background-position: 50% 100%;
      cursor: pointer;
      padding: 0.125rem 0.25rem;
      margin: 0 0.25rem;

      &:last-child {
        margin-right: 0;
      }

      &:hover, &:active, &:focus {
        color: #f6f8fa;
        background-size: 100% 100%;
      }
    }
  }

  &__close {
    position: absolute;
    top: 0.5rem;
    right: 0.5rem;
    background: #F5ECDA;
    border-radius: 50%;
    border: none;
    cursor: pointer;
    color: #242629;
    padding: 0.25rem;
    z-index: 2;
    transition: color 0.2s ease-in-out;

    &:hover, &:active, &:focus {
      color: #0f3562;
    }
  }
}
</style>
