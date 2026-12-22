<template>
  <div class="map">
    <span
      data-tutorial-id="location"
      class="map__tutorial-ref"
      :style="{ left: `${tutorialReferencePosition.x}%`, top: `${tutorialReferencePosition.y}%` }"
    />
    <transition name="map__factions-legend">
      <FactionsLegend
        v-if="layers.factions !== undefined && layers.factions.t > 0.5"
        class="map__factions-legend"
      />
    </transition>
    <transition name="map__measurement-result">
      <MeasurementResult
        v-if="measurementActive && measurementResult !== null"
        :measurement="measurementResult"
        class="map__measurement-result"
        @close="measurementStore.toggle()"
      />
    </transition>
  </div>
</template>

<script>
import {
  Group,
  Mesh,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass'
import { markRaw } from 'vue'
import { useMainStore } from '@/stores/main'
import { useMeasurementStore } from '@/stores/measurement'
import MapControls from '@/components/map/MapControls'
import Highlight from '@/components/map/layers/Highlight'
import fragmentShader from '@/components/map/mapFragmentShader'
import textFragmentShader from '@/components/map/mapTextFragmentShader'
import ShatteringPass from '@/components/map/ShatteringPass'
import TextureManager from '@/components/map/TextureManager'
import { clamp01, lerp, prefersReducedMotion } from '@/utils'
import { project, unproject } from '@/projection'
import Factions from '@/components/map/layers/Factions'
import Graticule from '@/components/map/layers/Graticule'
import SilverKingdoms from '@/components/map/layers/SilverKingdoms'
import Oathgates from '@/components/map/layers/Oathgates'
import Shadesmar from '@/components/map/layers/Shadesmar'
import FactionsLegend from '@/components/map/layers/FactionsLegend.vue'
import Measurement from '@/components/map/Measurement'
import MeasurementResult from '@/components/map/MeasurementResult.vue'

const INTERACTIONS = ['pointermove', 'pointerdown', 'wheel', 'keydown']
const MAP_DETAILS = ['map', 'map_text', 'text_pattern']
const LAYER_TEXTURES = {
  shadesmar: ['shadesmar_map_bg', 'shadesmar_map_text'],
  factions: ['factions'],
  oathgates: ['oathgates_text', 'text_pattern'],
  silverKingdoms: ['silver_kingdoms', 'silver_kingdoms_text', 'text_pattern']
}

export default {
  name: 'Map',
  components: { MeasurementResult, FactionsLegend },
  props: {
    transitions: {
      type: Boolean
    }
  },
  emits: ['ready', 'error'],
  setup () {
    const store = useMainStore()
    const measurementStore = useMeasurementStore()
    return { store, measurementStore }
  },
  data () {
    return {
      textHoverProgress: 0,
      textActiveProgress: 0,
      perpendicularityTransition: 0,
      perpendicularityTransitionDirection: 0,
      detailProgress: 0,
      dimmingProgress: 0,
      dimmingProgressDirection: 0,
      layers: {},
      tutorialReferencePosition: {
        x: 0,
        y: 0
      },
      measurementResult: null
    }
  },
  computed: {
    layersActive () {
      return this.store.layersActive
    },
    measurementActive () {
      return this.measurementStore.active
    },
    activeLocation () {
      return this.transitions && this.$route.name === 'locations' ? this.store.mappings.locations[this.$route.params.id] : null
    },
    activeEvent () {
      return this.transitions ? this.store.activeEvent : null
    }
  },
  watch: {
    activeEvent (event, oldEvent) {
      this.onEventChanged(event, oldEvent)
    },
    activeLocation (location, oldLocation) {
      this.onLocationChanged(location, oldLocation)
    },
    layersActive: {
      handler (layersActive) {
        this.updateLayers(layersActive)
      },
      deep: true
    },
    '$route.query.speed' (newSpeed) {
      if (newSpeed !== undefined) {
        this.controls.keyboardSpeed = Number.parseFloat(newSpeed)
      }
    },
    measurementActive (active) {
      if (active) {
        this.measurementResult = {}
        // Sync visuals if activating
        this.measurement.syncFromStore()
      } else {
        this.measurementResult = null
      }

      if (!active) {
        this.measurement.reset()
      }
    }
  },
  mounted () {
    if (this.measurementActive) {
      this.measurementResult = {}
    }

    try {
      this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
      this.renderer.setPixelRatio(window.devicePixelRatio)
      this.renderer.setSize(window.innerWidth, window.innerHeight)
      this.renderer.sortObjects = false
      // Reading the errors makes the page wait for the graphics card
      this.renderer.debug.checkShaderErrors = import.meta.env.DEV

      this.textureManager = new TextureManager(this.renderer, this.$t('texture-locale'))

      this.composer = new EffectComposer(this.renderer)
    } catch (error) {
      this.$emit('error', error)
      return
    }

    if (import.meta.env.MAP_DEBUG === 'true') {
      import('stats.js').then(({ default: Stats }) => {
        this.stats = new Stats()
        this.stats.dom.style.width = '80px'
        this.stats.dom.style.right = '0px'
        document.body.appendChild(this.stats.dom)
      })
    }

    this.textureManager.load(['map_bg', 'transition'], true)
      .then(this.setupScene)
      .then(() => this.compile(this.plane, this.textPlane))
      .then(() => {
        this.$el.prepend(this.renderer.domElement)
        INTERACTIONS.forEach(type => window.addEventListener(type, this.onInteraction, { passive: true }))
        this.renderer.domElement.addEventListener('webglcontextrestored', () => {
          this.lastView = undefined
        })

        Object.values(this.layers).forEach((layer) => {
          layer.visible = false
          layer.changeVisibility = true
        })
        this.updateLayers(this.layersActive)
        this.update()

        this.$emit('ready')

        this.onEventChanged(this.activeEvent, null)
        this.onLocationChanged(this.activeLocation, null)

        this.loadRemainingTextures()
        this.compile(this.scene)
      })
      .catch((error) => {
        this.$emit('error', error)
      })
  },
  unmounted () {
    INTERACTIONS.forEach(type => window.removeEventListener(type, this.onInteraction))
    this.renderer.dispose()
    cancelAnimationFrame(this.latestAnimationFrame)

    if (this.stats && this.stats.dom) {
      this.stats.dom.remove()
    }
  },
  methods: {
    async compile (...objects) {
      // Prepares the shaders in the background, otherwise their first use would freeze the page
      await Promise.all(objects.map(object => this.renderer.compileAsync(object, this.camera, this.scene)))
    },
    async loadRemainingTextures () {
      const steps = [
        () => Promise.all([
          this.textureManager.load(MAP_DETAILS, true),
          this.textureManager.loadData('hover_text', false, true, false, 'gb').then((data) => {
            this.hoverTexture = data
          })
        ])
      ]

      if (this.textureManager.useHq && !navigator.connection?.saveData) {
        steps.push(() => this.textureManager.load(['map_bg', ...MAP_DETAILS]))
      }

      for (const step of steps) {
        // The map stays usable without these textures
        await step().catch(error => console.error(error))
      }
    },
    setupScene () {
      const textures = this.textureManager.uniforms

      this.camera = markRaw(new PerspectiveCamera(
        60,
        window.innerWidth / window.innerHeight,
        0.01,
        1e3
      ))
      this.camera.position.set(30, -10, 40)

      this.controls = markRaw(new MapControls(this.camera, this.renderer.domElement))
      this.controls.addEventListener('click', ({ position, ctrlKey }) => {
        if (this.measurementActive) {
          this.measurementResult = this.measurement.click(position, ctrlKey)

          if (this.$gtag) {
            this.$gtag.event('measurement_use', { event_category: 'engagement' })
          }

          return
        }

        this.textActiveProgress = 1
        const location = this.queryHover(position.x, position.y)

        if (location !== null && (this.activeLocation === null || location !== this.activeLocation.mapId)) {
          this.$router.push(`/${this.$route.params.locale}/locations/${this.store.locationsByMapId[location].id}`)
        } else if (location === null) {
          if (this.$route.name !== 'root') {
            this.$router.push(`/${this.$route.params.locale}`)
          } else {
            this.store.unselectEvent()
          }
        }
      })

      this.controls.addEventListener('escape', () => {
        if (this.measurementActive) {
          this.measurement.reset()
          this.measurementResult = {}
        }
      })

      const customSpeed = this.$route.query.speed
      if (customSpeed !== undefined) {
        this.controls.keyboardSpeed = Number.parseFloat(customSpeed)
      }

      this.highlights = new Group()

      const [cityDots, shadesmarCityDots] = Object.values(this.store.mappings.locations)
        .filter(l => l.cityDot)
        .reduce(
          (result, l) => {
            result[l.shadesmar === true ? 1 : 0].push(new Vector2(l.coordinates.x - 512, 256 - l.coordinates.y))
            return result
          },
          [[], []]
        )
      const geo = new PlaneGeometry(2, 2, 1, 1)
      this.mapMaterial = markRaw(new ShaderMaterial({
        // language=GLSL
        vertexShader: `
          varying vec2 vUv;

          void main() {
            vUv = uv;

            gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(512, 256, 1.0), 1.0);
          }
        `,
        fragmentShader: fragmentShader
          .replace('#define CITY_DOTS_COUNT 0', `#define CITY_DOTS_COUNT ${cityDots.length}`)
          .replace('#define SHADESMAR_CITY_DOTS_COUNT 0', `#define SHADESMAR_CITY_DOTS_COUNT ${shadesmarCityDots.length}`),
        uniforms: {
          BgTexture: textures.map_bg,
          OutlineTexture: textures.map,
          ShadesmarBgTexture: textures.shadesmar_map_bg,
          TransitionTexture: textures.transition,
          DetailTransition: { value: 0 },
          Transition: { value: 0 },
          PerpTransition: { value: 0 },
          PerpLocation: { value: new Vector2() },
          PerpPeriod: { value: 3.05355 },
          DimTransition: { value: this.dimmingProgress },
          Time: { value: 0 },
          CityDots: { value: cityDots },
          ShadesmarCityDots: { value: shadesmarCityDots }
        },
        extensions: {
          derivatives: true
        }
      }))

      const textMaterial = markRaw(new ShaderMaterial({
        // language=GLSL
        vertexShader: `
          varying vec2 vUv;

          void main() {
            vUv = uv;

            gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(512, 256, 1.0), 1.0);
          }
        `,
        fragmentShader: textFragmentShader,
        uniforms: {
          Texture: textures.map_text,
          ShadesmarTexture: textures.shadesmar_map_text,
          PatternTexture: textures.text_pattern,
          TransitionTexture: textures.transition,
          Transition: { value: 0 },
          HoveredItem: { value: 0 },
          ActiveItem: { value: 0 },
          HoverProgress: { value: 0 },
          ActiveProgress: { value: 0 },
          Opacity: { value: 1 }
        },
        extensions: {
          derivatives: true
        },
        transparent: true,
        depthTest: false
      }))

      this.plane = markRaw(new Mesh(geo, this.mapMaterial))
      this.plane.frustumCulled = false

      this.textPlane = markRaw(new Mesh(geo, textMaterial))
      this.textPlane.position.z = 1
      this.textPlane.frustumCulled = false

      this.awaitedLayers = new Set()
      this.layers = {
        shadesmar: markRaw(new Shadesmar()),
        graticule: markRaw(new Graticule()),
        silverKingdoms: markRaw(new SilverKingdoms(textures)),
        oathgates: markRaw(new Oathgates(textures)),
        factions: markRaw(new Factions(textures.factions))
      }
      this.measurement = markRaw(new Measurement())

      this.scene = markRaw(new Scene())
      this.scene.add(
        this.plane,
        this.layers.graticule,
        this.textPlane,
        this.highlights,
        this.layers.factions,
        this.layers.silverKingdoms,
        this.layers.oathgates,
        this.measurement
      )

      this.composer.addPass(new RenderPass(this.scene, this.camera))
      this.shatteringPass = markRaw(new ShatteringPass())
      this.composer.addPass(this.shatteringPass)
    },
    onEventChanged (event, oldEvent) {
      this.highlights.children.forEach(h => h.leave())

      this.perpendicularityTransitionDirection = -1

      if (event !== null && event.perpendicularity) {
        this.openPerpendicularity(event)
      }

      if (event !== null && event.shadesmar) {
        this.enterLayer('shadesmar')
      } else if (
        oldEvent !== null && oldEvent.shadesmar &&
        !this.layersActive.shadesmar && !(this.activeLocation !== null && this.activeLocation.shadesmar)
      ) {
        this.leaveLayer('shadesmar')
      }

      if (event !== null && event.specialEffect === 'shattering') {
        this.shatteringPass.enter()
      } else if (oldEvent !== null && oldEvent.specialEffect === 'shattering') {
        this.shatteringPass.leave()
      }

      if (event !== null && event.specialEffect === 'factions') {
        this.enterLayer('factions')
      } else if (oldEvent !== null && oldEvent.specialEffect === 'factions') {
        this.leaveLayer('factions')
      }

      if (event === null) {
        return
      }

      const newPosition = event.coordinates
      const target = new Vector3(newPosition.x - 512, 256 - newPosition.y, 0)

      if (event.hideMarker !== true) {
        this.highlights.add(new Highlight(target.x, target.y, event.specialEffect === 'shattering' ? 2 : undefined))
      }

      if (event.perpendicularity) {
        this.mapMaterial.uniforms.PerpLocation.value.set(target.x, target.y)
      }

      this.$nextTick(() => {
        const cardHeight = document.querySelector(`.event-card[data-id="${event.id}"]`).clientHeight
        this.controls.transitionTo(target.setY(target.y - 10), newPosition.zoom !== undefined ? newPosition.zoom : 0.7, cardHeight)
      })
    },
    async openPerpendicularity (event) {
      if (!this.textureManager.isLoaded(['shadesmar_map_bg'])) {
        await this.textureManager.load(['shadesmar_map_bg']).catch(error => console.error(error))
      }

      if (this.activeEvent === event) {
        this.perpendicularityTransitionDirection = 1
      }
    },
    onLocationChanged (location, oldLocation) {
      if (location !== null && location.shadesmar) {
        this.enterLayer('shadesmar')
      } else if (
        oldLocation !== null && oldLocation.shadesmar &&
        !this.layersActive.shadesmar && !(this.activeEvent !== null && this.activeEvent.shadesmar)
      ) {
        this.leaveLayer('shadesmar')
      }

      if (location === null) {
        return
      }

      const newPosition = location.coordinates
      const target = new Vector3(newPosition.x - 512, 256 - newPosition.y, 0)

      this.controls.transitionTo(target, newPosition.zoom !== undefined ? newPosition.zoom : 0.7)
    },
    update (timestamp) {
      if (this.stats) {
        this.stats.begin()
      }
      this.resizeCanvasToDisplaySize()

      let delta = 0
      if (timestamp !== undefined && this.lastTimestamp !== undefined) {
        delta = timestamp - this.lastTimestamp
      }

      this.perpendicularityTransition += this.perpendicularityTransitionDirection * 0.003 * delta

      if (this.perpendicularityTransition <= 0 || this.perpendicularityTransition >= 1) {
        this.perpendicularityTransition = clamp01(this.perpendicularityTransition)
        this.perpendicularityTransitionDirection = 0
      }

      if (this.textureManager.isLoaded(MAP_DETAILS)) {
        this.detailProgress = prefersReducedMotion() ? 1 : clamp01(this.detailProgress + 0.002 * delta)
      }

      this.dimmingProgress += this.dimmingProgressDirection * 0.003 * delta

      if (this.dimmingProgress <= 0 || this.dimmingProgress >= 1) {
        this.dimmingProgress = clamp01(this.dimmingProgress)
        this.dimmingProgressDirection = 0
      }

      this.highlights.children.forEach(h => h.update(this.camera, timestamp, delta))
      Object.values(this.layers).forEach(h => h.update(this.camera, timestamp, delta))

      this.controls.update(delta)

      const tutorialPos = new Vector3(206.9, -21.2, 0)
      tutorialPos.project(this.camera)

      this.tutorialReferencePosition.x = (tutorialPos.x + 1) * 0.5 * 100
      this.tutorialReferencePosition.y = (1 - tutorialPos.y) * 0.5 * 100

      this.mapMaterial.uniforms.DetailTransition.value = this.detailProgress
      this.mapMaterial.uniforms.PerpTransition.value = this.perpendicularityTransition
      this.mapMaterial.uniforms.DimTransition.value = this.dimmingProgress
      this.mapMaterial.uniforms.Time.value = timestamp / 1000

      this.mapMaterial.uniforms.Transition.value = this.layers.shadesmar.progress
      this.textPlane.material.uniforms.Transition.value = this.layers.shadesmar.progress
      this.textPlane.material.uniforms.Opacity.value = lerp(0.5, 1, 1 - this.dimmingProgress) * this.detailProgress

      document.body.style.cursor = 'initial'

      if (this.measurementActive) {
        document.body.style.cursor = 'crosshair'
        this.measurement.update(this.camera, timestamp, delta)
      }

      this.updateTextHighlights(delta)

      this.textPlane.material.uniforms.HoveredItem.value = this.lastHoveredItem !== null ? this.lastHoveredItem : 0
      this.textPlane.material.uniforms.HoverProgress.value = this.textHoverProgress

      this.textPlane.material.uniforms.ActiveItem.value = this.lastActiveLocation !== null ? this.lastActiveLocation : 0
      this.textPlane.material.uniforms.ActiveProgress.value = this.textActiveProgress

      this.updateCompassRotation()

      if (this.needsRender()) {
        this.composer.render(delta)
      }

      this.lastTimestamp = timestamp

      if (this.stats) {
        this.stats.end()
      }

      this.latestAnimationFrame = requestAnimationFrame(this.update)
    },
    onInteraction () {
      this.lastInteraction = performance.now()
    },
    needsRender () {
      // Everything visible on the map that does not move by itself
      const { position, rotation } = this.camera
      const view = [
        ...[...position, rotation.x].map(n => n.toFixed(4)),
        this.renderer.domElement.width,
        this.renderer.domElement.height,
        this.textureManager.changes,
        this.detailProgress,
        this.perpendicularityTransition,
        this.dimmingProgress,
        this.lastHoveredItem,
        this.textHoverProgress,
        this.lastActiveLocation,
        this.textActiveProgress,
        ...Object.values(this.layers).flatMap(({ visible, t, progress }) => [visible, t, progress]),
        this.highlights.children.length,
        this.measurement.children.length
      ].join()

      const animated = this.highlights.children.length > 0 ||
        this.measurement.children.length > 0 ||
        this.perpendicularityTransition > 0 ||
        this.layers.factions.enabled ||
        this.layers.oathgates.enabled ||
        this.shatteringPass.enabled

      // Drawing goes on for a while after an interaction, so that the graphics card is not asleep for the next one
      const awake = performance.now() - this.lastInteraction < 5000

      const changed = view !== this.lastView
      this.lastView = view

      return animated || awake || changed
    },
    updateTextHighlights (delta) {
      const hoveredItem = this.queryHover(this.controls.textHoverPosition.x, this.controls.textHoverPosition.y)

      this.textHoverProgress = clamp01(this.textHoverProgress + (hoveredItem !== null ? 0.006 : -0.006) * delta)

      if (hoveredItem !== this.lastHoveredItem && hoveredItem !== null) {
        this.textHoverProgress = 0
        this.lastHoveredItem = hoveredItem
      } else if (hoveredItem !== this.lastHoveredItem && hoveredItem === null && this.textHoverProgress === 0) {
        this.lastHoveredItem = null
      }

      if (hoveredItem !== null) {
        document.body.style.cursor = 'pointer'
      }

      this.textActiveProgress = clamp01(this.textActiveProgress + (this.activeLocation !== null ? 0.0 : -0.006) * delta)

      if (this.activeLocation !== this.lastActiveLocation && this.activeLocation !== null) {
        this.textActiveProgress = 1
        this.lastActiveLocation = this.activeLocation.mapId
      } else if (this.activeLocation !== this.lastActiveLocation && this.activeLocation === null && this.textActiveProgress === 0) {
        this.lastActiveLocation = null
      }
    },
    queryHover (x, y) {
      if (this.hoverTexture === undefined || this.measurementActive) {
        return null
      }

      const hoverX = Math.trunc((x + 512) * this.hoverTexture.width / 1024)
      const hoverY = Math.trunc((256 - y) * this.hoverTexture.height / 512)

      const hoveredItem = this.hoverTexture.data[(hoverY * this.hoverTexture.width + hoverX) * 2 + (this.layers.shadesmar.enabled ? 0 : 1)]
      if (hoveredItem === undefined || hoveredItem <= 0) {
        return null
      }

      return hoveredItem
    },
    resizeCanvasToDisplaySize () {
      const canvas = this.renderer.domElement
      const pixelRatio = window.devicePixelRatio
      // look up the size the canvas is being displayed
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      // adjust displayBuffer size to match
      if (canvas.width !== Math.floor(width * pixelRatio) || canvas.height !== Math.floor(height * pixelRatio)) {
        this.renderer.setPixelRatio(pixelRatio)
        // you must pass false here or three.js sadly fights the browser
        this.renderer.setSize(width, height, false)
        this.camera.aspect = width / height
        this.camera.updateProjectionMatrix()
        // update any render target sizes here
      }
    },
    async enterLayer (layer) {
      const textures = LAYER_TEXTURES[layer] ?? []

      if (!this.textureManager.isLoaded(textures)) {
        this.awaitedLayers.add(layer)

        try {
          await this.textureManager.load(textures)
        } catch (error) {
          console.error(error)
          this.awaitedLayers.delete(layer)
        }

        // The layer may have been left or entered in the meantime
        if (!this.awaitedLayers.delete(layer)) {
          return
        }
      }

      const layerData = this.layers[layer]

      layerData.enter()

      if (layerData.dimming) {
        this.dimmingProgressDirection = 1
      }
    },
    leaveLayer (layer) {
      this.awaitedLayers.delete(layer)

      const layerData = this.layers[layer]

      layerData.leave()

      if (layerData.dimming && Object.keys(this.layersActive)
        .filter(l => l !== layer)
        .every(l => this.layers[l].dimming ? !this.layersActive[l] && !this.isLayerActivatedByEntry(l) : true)) {
        this.dimmingProgressDirection = -1
      }
    },
    updateLayers (layersActive) {
      Object.keys(layersActive).forEach((layer) => {
        if (layersActive[layer]) {
          this.enterLayer(layer)
        } else if (!layersActive[layer] && !this.isLayerActivatedByEntry(layer)) {
          this.leaveLayer(layer)
        }
      })
    },
    isLayerActivatedByEntry (layer) {
      if (this.activeEvent === null) {
        return layer === 'shadesmar' && this.activeLocation !== null ? this.activeLocation.shadesmar : false
      }

      if (layer === 'shadesmar') {
        return this.activeEvent.shadesmar
      }

      if (layer === 'factions') {
        return this.activeEvent.specialEffect === 'factions'
      }

      return false
    },

    updateCompassRotation () {
      // Get button
      if (this.compassBtn === undefined || !document.body.contains(this.compassBtn)) {
        this.compassBtn = document.querySelector('[data-tutorial-id="measure-button"]')
      }

      const btn = this.compassBtn

      if (btn === null) {
        return
      }
      //Get Midpoint
      const rect = btn.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2

      const ndc = new Vector2(
        (x / window.innerWidth) * 2 - 1,
        -(y / window.innerHeight) * 2 + 1
      )

      //Cast ray from camera to midpoint
      const raycaster = new Raycaster()
      raycaster.setFromCamera(ndc, this.camera)

      //Intersect ray with plane
      const planeZ = new Plane(new Vector3(0, 0, 1), 0)
      const target = new Vector3()
      raycaster.ray.intersectPlane(planeZ, target)

      if (target === null) {
        return
      }

      //Find North Pole
      const geo = unproject(target)
      const northGeo = { lat: geo.lat + 0.01, lng: geo.lng }
      const northPos = project(northGeo)
      const dx = northPos.x - target.x
      const dy = northPos.y - target.y

      //Calculate angle and apply
      const angle = 90 - (Math.atan2(dy, dx) * 180 / Math.PI) - 45 //the icon is 45° by default
      const svg = btn.querySelector('.feather-compass')
      if (svg) {
        svg.style.transform = `rotate(${angle}deg)`
      }
    }
  }
}
</script>

<style lang="scss">
.map {
  display: flex;
  align-items: stretch;
  justify-content: stretch;
  position: relative;
  height: 100%;
  flex: 1;
  min-height: 0;

  canvas {
    width: 100% !important;
    height: 100% !important;
    z-index: 0;
    position: relative;

    &:focus {
      outline: none;
    }

    &:focus-visible {
      outline-color: #FFFFFF !important;
      outline-offset: -4px;
    }
  }

  &:after {
    position: absolute;
    content: '';
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
    box-shadow: inset 0 0 60px rgba(0, 0, 0, 0.6);
    z-index: 10;
  }

  &__tutorial-ref {
    position: absolute;
    pointer-events: none;
  }

  &__factions-legend, &__measurement-result {
    position: absolute;
    top: 2rem;
    z-index: 11;

    [dir=ltr] & {
      left: 2rem;
    }

    [dir=rtl] & {
      right: 2rem;
    }

    @media (max-width: 640px) {
      top: 6rem;

      [dir=ltr] & {
        right: 2rem;
      }

      [dir=rtl] & {
        left: 2rem;
      }
    }

    &-enter-active, &-leave-active {
      transition: opacity 0.3s ease-in-out;
    }

    &-enter-from, &-leave-to {
      opacity: 0;
    }

    &-enter-to, &-leave-from {
      opacity: 1;
    }
  }
}
</style>
