<template>
  <div
    class="spoiler-warning__wrapper"
    @click.self="close"
  >
    <div
      class="spoiler-warning"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="spoiler-warning__text"
    >
      <Markdown
        id="spoiler-warning__text"
        class="spoiler-warning__text"
        :content="$t('ui.spoiler-warning.text', { book: $t(`tags.${book}`) })"
      />
      <div class="spoiler-warning__buttons">
        <button
          ref="close"
          @click="close"
        >
          {{ $t('ui.close') }}
        </button>
        <button @click="confirm">
          {{ $t('ui.spoiler-warning.confirm') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import Markdown from '@/components/Markdown.vue'
import { useMainStore } from '@/stores/main'
import tagCategories from '@/stores/tags.json'

export default {
  name: 'SpoilerWarning',
  components: { Markdown },
  props: {
    entry: {
      type: String,
      required: true
    }
  },
  setup () {
    const store = useMainStore()
    return { store }
  },
  computed: {
    book () {
      const [type, id] = this.entry.split('/', 2)
      const books = tagCategories.find(category => category.id === 'books').tags.map(tag => tag.id)

      return this.store.mappings[type][id].tags.find(tag => books.includes(tag))
    }
  },
  mounted () {
    this.$refs.close.focus()
    document.addEventListener('keyup', this.closeOnEscape)
  },
  unmounted () {
    document.removeEventListener('keyup', this.closeOnEscape)
  },
  methods: {
    closeOnEscape (event) {
      if (event.key === 'Escape') {
        this.close()
      }
    },
    close () {
      this.store.blockedEntry = null
    },
    confirm () {
      this.store.confirmedEntries.push(this.entry)
      this.close()
      this.$router.push(`/${this.$route.params.locale}/${this.entry}`)
    }
  }
}
</script>

<style lang="scss">
.spoiler-warning {
  position: relative;
  box-sizing: border-box;
  max-width: 350px;
  margin: 1rem;
  padding: 1rem;
  font-size: 14px;
  text-align: center;
  cursor: auto;
  background: #F5ECDA url(../assets/paper.png);
  clip-path: polygon(0.5rem 0, calc(100% - 0.5rem) 0, 100% 0.5rem, 100% calc(100% - 0.5rem), calc(100% - 0.5rem) 100%, 0.5rem 100%, 0 calc(100% - 0.5rem), 0 0.5rem);

  &-enter-active, &-leave-active {
    transition: opacity 0.3s ease-in-out;
  }

  &-enter-from, &-leave-to {
    opacity: 0;
  }

  &__wrapper {
    position: fixed;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    cursor: pointer;
  }

  &__buttons button {
    color: inherit;
    transition: all 0.2s ease-in-out;
    font-size: 1em;
    appearance: none;
    outline: none;
    border: none;
    background-color: transparent;
    background-image: linear-gradient(0deg, #0f3562 0%, #0f3562 100%);
    background-repeat: no-repeat;
    background-size: 100% 0.1em;
    background-position: 50% 100%;
    cursor: pointer;
    padding: 0.125rem 0.25rem;
    margin: 0 0.25rem;

    &:hover, &:active, &:focus {
      color: #f6f8fa;
      background-size: 100% 100%;
    }
  }
}
</style>
