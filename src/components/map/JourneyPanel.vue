<template>
  <div class="measurement-result journey-panel">
    <div class="measurement-result__content">
      <button
        class="measurement-result__close"
        :title="$t('ui.close')"
        @click="store.disableTagSeparation(tag)"
      >
        <VueFeather type="x" />
      </button>
      <h2>
        <button
          class="journey-panel__toggle"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          {{ $t(`tags.${tag}`) }}
          <VueFeather
            :type="expanded ? 'chevron-up' : 'chevron-down'"
            :size="16"
          />
        </button>
      </h2>
      <p v-if="expanded">
        {{ $t('ui.journey.explanation') }}
      </p>
    </div>
  </div>
</template>

<script>
import VueFeather from 'vue-feather'
import { useMainStore } from '@/stores/main'

export default {
  name: 'JourneyPanel',
  components: { VueFeather },
  props: {
    tag: {
      type: String,
      required: true
    }
  },
  setup () {
    const store = useMainStore()
    return { store }
  },
  data () {
    return {
      // Small screens have no room for more than the name
      expanded: window.innerWidth > 640
    }
  }
}
</script>

<style lang="scss">
.journey-panel {
  &__toggle {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
    margin-right: 2rem;
  }

  @media (max-width: 640px) {
    h2 {
      font-size: 1rem;
    }
  }
}
</style>
