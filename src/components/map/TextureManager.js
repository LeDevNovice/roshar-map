import isMobile from 'is-mobile'
import {
  DataTexture,
  ImageBitmapLoader,
  LinearFilter,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  RGB_S3TC_DXT1_Format,
  RGBAFormat,
  Texture,
  Vector2,
  WebGLUtils
} from 'three'
import { DDSLoader } from 'three/examples/jsm/loaders/DDSLoader'

const textureUrls = import.meta.glob('/src/assets/textures/**/*', {
  eager: true,
  query: '?url',
  import: 'default'
})

const STRIP_HEIGHT = 256

const TEXTURES = {
  map_bg: { hqAvailable: true, lossy: true, compressedPixelFormat: RGB_S3TC_DXT1_Format },
  map: { hqAvailable: true },
  shadesmar_map_bg: { lossy: true, compressedPixelFormat: RGB_S3TC_DXT1_Format },
  transition: { pixelFormat: RedFormat },
  text_pattern: {
    pixelFormat: RedFormat,
    options: { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: NearestFilter }
  },
  map_text: { hqAvailable: true, localized: true },
  shadesmar_map_text: { hqAvailable: true, localized: true },
  factions: { hqAvailable: true, lossy: true },
  oathgates_text: { hqAvailable: true, localized: true, pixelFormat: RedFormat },
  silver_kingdoms: { hqAvailable: true, pixelFormat: RedFormat },
  silver_kingdoms_text: { hqAvailable: true, localized: true, pixelFormat: RedFormat }
}

function resolveTextureUrl (relativePath) {
  const key = `/src/assets/textures/${relativePath}`
  const url = textureUrls[key]
  if (!url) {
    throw new Error(`Missing texture asset: ${relativePath}`)
  }
  return url
}

/**
 * Manages texture loading and texture paths.
 */
export default class TextureManager {
  /**
   * @param {object} renderer - The Three.js renderer.
   * @param {string} locale - The current locale.
   */
  constructor (renderer, locale) {
    const maxTextureSize = renderer.capabilities.maxTextureSize
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
    this.useHq = maxTextureSize >= 8192 && !isMobile({ tablet: true, featureDetect: true }) && !isSafari
    this.webpPromise = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        this.webpSupported = true
        resolve()
      }
      img.onerror = () => {
        this.webpSupported = false
        resolve()
      }
      img.src = 'data:image/webp;base64,UklGRjIAAABXRUJQVlA4ICYAAACyAgCdASoCAAEALmk0mk0iIiIiIgBoSygABc6zbAAA/v56QAAAAA=='
    })
    const context = renderer.getContext()
    this.utils = new WebGLUtils(context, renderer.extensions, renderer.capabilities)
    this.supportedCompressionFormats = context.getExtension('WEBGL_compressed_texture_s3tc')
      ? context.getParameter(context.COMPRESSED_TEXTURE_FORMATS)
      : []
    this.locale = locale
    this.renderer = renderer

    // Shared by the materials, so that a texture can be loaded or replaced after they are created
    this.uniforms = Object.fromEntries(Object.keys(TEXTURES).map(name => [name, { value: null }]))
    this.pending = {}
    this.changes = 0
  }

  /**
   * Builds the path for a texture.
   * @param {string} prefix - Prefix for the texture name.
   * @param {string} name - Base name of the texture.
   * @param {boolean} localized - Whether the texture is localized.
   * @param {boolean} lossy - Whether to use lossy compression.
   * @param {string} compressedFormat - The compressed format (e.g., 'dxt').
   * @returns {string} - The constructed path.
   */
  buildPath (prefix, name, localized, lossy, compressedFormat) {
    const fallbackExt = lossy === true && (localized === undefined || localized === false) ? 'jpg' : 'png'
    const uncompressedExt = this.webpSupported ? 'webp' : fallbackExt
    const ext = this.supportsCompression(compressedFormat) ? 'dds' : uncompressedExt
    const base = `${prefix}${name}.${ext}`

    if (localized === undefined || localized === false) {
      return `${lossy ? 'lossy' : 'lossless'}/${base}`
    }

    return `localized/${this.locale}/${base}`
  }

  /**
   * Checks if a compression format is supported.
   * @param {string} format - The compression format.
   * @returns {boolean} - True if supported, false otherwise.
   */
  supportsCompression (format) {
    return format !== undefined && this.supportedCompressionFormats.includes(this.utils.convert(format))
  }

  /**
   * Checks if textures are ready to be drawn, in any quality.
   * @param {string[]} names - The names of the textures.
   * @returns {boolean} - True if all of them are loaded.
   */
  isLoaded (names) {
    return names.every(name => this.uniforms[name].value !== null)
  }

  /**
   * Loads textures into their uniforms, unless they already are.
   * @param {string[]} names - The names of the textures.
   * @param {boolean} [light] - Whether to load the smallest files instead of the best quality.
   * @returns {Promise<void>} - Promise resolving once all the textures are loaded.
   */
  async load (names, light = false) {
    await this.webpPromise
    await Promise.all(names.map(name => this.loadTexture(name, light)))
  }

  /**
   * Loads a texture into its uniform.
   * @param {string} name - The name of the texture.
   * @param {boolean} light - Whether to load the smallest file instead of the best quality.
   * @returns {Promise<void>} - Promise resolving once the texture is loaded.
   */
  loadTexture (name, light) {
    const texture = TEXTURES[name]
    const compressed = !light && this.supportsCompression(texture.compressedPixelFormat)
    const url = resolveTextureUrl(this.buildPath(
      texture.hqAvailable && this.useHq && !light ? 'hq_' : '',
      name,
      texture.localized,
      texture.lossy,
      compressed ? texture.compressedPixelFormat : undefined
    ))

    const options = {
      format: compressed ? texture.compressedPixelFormat : texture.pixelFormat ?? RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      ...texture.options
    }

    this.pending[url] ??= (compressed
      ? new DDSLoader().loadAsync(url).then(data => Object.assign(data, options))
      : this.loadInStrips(url, options)
    ).then((data) => {
      this.uniforms[name].value?.dispose()
      this.uniforms[name].value = data
      this.changes++
    }).catch((error) => {
      delete this.pending[url]
      throw new Error(`Could not load texture '${name}'`, { cause: error })
    })

    return this.pending[url]
  }

  /**
   * Loads an image without blocking the page: it is decoded in the background and sent to the graphics card
   * one strip per frame, since sending the biggest ones at once would freeze the map.
   * @param {string} url - The URL of the image.
   * @param {object} options - The properties of the texture.
   * @returns {Promise<DataTexture>} - Promise resolving to the texture once it is complete.
   */
  async loadInStrips (url, options) {
    const image = await new ImageBitmapLoader()
      .setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      .loadAsync(url)
    const texture = Object.assign(new DataTexture(null, image.width, image.height), options)
    texture.source.dataReady = false
    texture.needsUpdate = true
    this.renderer.initTexture(texture)

    for (let y = 0; y < image.height; y += STRIP_HEIGHT) {
      const height = Math.min(STRIP_HEIGHT, image.height - y)
      // Flipping has to happen here: Firefox sends the top of the image for every strip that is only cropped
      const strip = await createImageBitmap(image, 0, image.height - y - height, image.width, height, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none'
      })
      await new Promise(resolve => requestAnimationFrame(resolve))

      const source = new Texture(strip)
      source.format = texture.format
      source.flipY = false
      source.generateMipmaps = false
      this.renderer.copyTextureToTexture(source, texture, null, new Vector2(0, y))
      strip.close()
    }

    image.close()

    return texture
  }

  /**
   * Loads raw texture data.
   * @param {string} name - Texture name.
   * @param {boolean} hqAvailable - Whether high quality is available.
   * @param {boolean} localized - Whether it is localized.
   * @param {boolean} lossy - Whether it is lossy.
   * @param {string} channelsToKeep - String of channels to keep (e.g. "rgba").
   * @returns {Promise<{width: number, height: number, data: Uint8ClampedArray|Array}>} - The loaded data.
   */
  loadData (name, hqAvailable, localized, lossy, channelsToKeep) {
    const channels = {}
    channelsToKeep.split('').forEach((c) => {
      channels[c] = channelsToKeep.indexOf(c)
    })

    const channelNames = Object.keys(channels)

    return this.webpPromise.then(() => new Promise((resolve, reject) => {
      const image = new Image()

      image.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height

        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)

        const raw = ctx.getImageData(0, 0, canvas.width, canvas.height)

        canvas.remove()

        const data = channelNames.length < 4 ? new Array(channelNames.length * raw.width * raw.height) : raw.data

        if (channelNames.length < 4) {
          for (let i = 0; i < raw.data.length / 4; i++) {
            if (channels.r !== undefined) {
              data[i * channelNames.length + channels.r] = raw.data[i * 4]
            }
            if (channels.g !== undefined) {
              data[i * channelNames.length + channels.g] = raw.data[i * 4 + 1]
            }
            if (channels.b !== undefined) {
              data[i * channelNames.length + channels.b] = raw.data[i * 4 + 2]
            }
            if (channels.a !== undefined) {
              data[i * channelNames.length + channels.a] = raw.data[i * 4 + 3]
            }
          }
        }

        resolve({ width: raw.width, height: raw.height, data })
      }

      image.onerror = errorEvent => reject(new Error(`Could not load texture '${name}': ${errorEvent.message}`))

      const path = this.buildPath(hqAvailable && this.useHq ? 'hq_' : '', name, localized, false)

      image.src = resolveTextureUrl(path)
    }))
  }
}
