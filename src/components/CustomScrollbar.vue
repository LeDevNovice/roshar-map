<template>
  <OverlayScrollbarsComponent
    ref="os"
    :options="finalOptions"
    :events="events"
    class="custom-scrollbar"
    defer
  >
    <slot />
  </OverlayScrollbarsComponent>
</template>

<script>
import { OverlayScrollbarsComponent } from "overlayscrollbars-vue";
import 'overlayscrollbars/styles/overlayscrollbars.css';

export default {
  name: 'CustomScrollbar',
  components: {
    OverlayScrollbarsComponent
  },
  props: {
    options: {
      type: Object,
      default: () => ({})
    }
  },
  emits: ['scroll', 'updated'],
  computed: {
    events() {
      return {
        scroll: (instance, event) => {
          this.$emit('scroll', event);
        },
        updated: (instance, onUpdatedArgs) => {
          this.$emit('updated', instance, onUpdatedArgs);
        }
      };
    },
    finalOptions() {
      // Basic deep merge for the structure we care about
      const defaults = {
        overflow: {
          x: 'hidden',
          y: 'scroll'
        },
        scrollbars: {
          theme: 'os-theme-roshar',
          autoHide: 'leave',
          clickScroll: true
        }
      };

      const opts = { ...defaults, ...this.options };
      if (this.options.overflow) {
        opts.overflow = { ...defaults.overflow, ...this.options.overflow };
      }
      if (this.options.scrollbars) {
        opts.scrollbars = { ...defaults.scrollbars, ...this.options.scrollbars };
      }
      return opts;
    }
  },
  beforeUnmount() {
    const elements = this.osInstance()?.elements();

    if (elements) {
      const { host, viewport } = elements;
      this.lastState = {
        host,
        hostAttribute: host.getAttribute('data-overlayscrollbars'),
        viewport,
        viewportAttribute: viewport.getAttribute('data-overlayscrollbars-viewport'),
        scrollTop: viewport.scrollTop
      };
    }
  },
  unmounted() {
    // The scrollbar is destroyed before the closing animation of a panel, which would lay out its content again
    // and show it from the top. Its attributes keep the content in place until the panel is gone.
    if (this.lastState) {
      const { host, hostAttribute, viewport, viewportAttribute, scrollTop } = this.lastState;
      host.setAttribute('data-overlayscrollbars', hostAttribute);
      viewport.setAttribute('data-overlayscrollbars-viewport', viewportAttribute);
      viewport.scrollTop = scrollTop;
    }
  },
  methods: {
    osInstance() {
      return this.$refs.os?.osInstance();
    },
    getElement() {
      return this.$refs.os?.getElement();
    }
  }
}
</script>

<style>
.os-theme-roshar {
  --os-size: 0.5rem;
  --os-handle-bg: rgba(72, 45, 0, 0.5);
  --os-handle-bg-hover: rgba(72, 45, 0, 0.7);
  --os-handle-bg-active: rgba(72, 45, 0, 0.7);
  --os-handle-border-radius: 0.25rem;
  --os-track-bg: transparent;
  --os-padding-perpendicular: 0;
  --os-padding-axis: 0;
}
</style>
