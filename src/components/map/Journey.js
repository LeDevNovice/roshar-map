import { BufferAttribute, BufferGeometry, Group, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three'

const CURVE_SEGMENTS = 60
const CURVE_BEND = 0.26
const RECENT_LEGS = 4

const colors = `
  const vec3 LINE = vec3(0.98, 0.945, 0.86);
  const vec3 BORDER = vec3(0.035, 0.13, 0.26);
`

export default class Journey extends Group {
  constructor () {
    super()

    // Lines and stops keep their size on the screen at any zoom
    this.sharedUniforms = {
      UnitsPerPixel: { value: 1 },
      Height: { value: 1 }
    }
  }

  show (stops) {
    const previous = [...this.children]

    const points = stops.map(({ x, y }) => new Vector2(x - 512, 256 - y))

    points.slice(1).forEach((end, i) => this.add(this.createLeg(points[i], end, points.length - 2 - i)))

    if (points.length > 0) {
      this.add(this.createStops(points))
    }

    // Only now, as the shaders are compiled again if nothing uses them in between
    previous.forEach((child) => {
      this.remove(child)
      child.geometry.dispose()
      child.material.dispose()
    })
  }

  createLeg (start, end, age) {
    // Curved, as the exact route is not known. This also keeps the way there and the way back apart
    const direction = end.clone().sub(start)
    const control = start.clone().add(end).multiplyScalar(0.5).add(new Vector2(-direction.y, direction.x).multiplyScalar(CURVE_BEND))

    const positions = []
    const normals = []
    const sides = []
    const distances = []
    const indices = []
    let length = 0
    let previous = start

    for (let i = 0; i <= CURVE_SEGMENTS; i++) {
      const t = i / CURVE_SEGMENTS
      const toControl = start.clone().lerp(control, t)
      const fromControl = control.clone().lerp(end, t)
      const point = toControl.clone().lerp(fromControl, t)
      const tangent = fromControl.sub(toControl).normalize()

      length += point.distanceTo(previous)
      previous = point

      for (const side of [1, -1]) {
        positions.push(point.x, point.y, 1)
        normals.push(-tangent.y * side, tangent.x * side, 0)
        sides.push(side)
        distances.push(length)
      }

      if (i > 0) {
        const k = i * 2
        indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }

    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
    geo.setAttribute('side', new BufferAttribute(new Float32Array(sides), 1))
    geo.setAttribute('along', new BufferAttribute(new Float32Array(distances), 1))
    geo.setIndex(indices)

    const mat = new ShaderMaterial({
      // language=GLSL
      vertexShader: `
        const float HALF_WIDTH = 14.;

        attribute float side;
        attribute float along;

        uniform float Height;

        varying float vAcross;
        varying float vAlong;

        void main() {
          vAcross = side * HALF_WIDTH;
          vAlong = along;

          float depth = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).w;
          float unitsPerPixel = 2. * depth / (projectionMatrix[1][1] * Height);

          gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * HALF_WIDTH * unitsPerPixel, 1.0);
        }
      `,
      // language=GLSL
      fragmentShader: `
        ${colors}

        const float DASH_PERIOD = 21.;
        const float DASH_HALF_LENGTH = 5.;
        const float ARROW_MIN_LENGTH = 46.;

        uniform float UnitsPerPixel;
        uniform float Length;
        uniform float Opacity;
        uniform float Scale;

        varying float vAcross;
        varying float vAlong;

        void main() {
          float along = vAlong / UnitsPerPixel;
          float total = Length / UnitsPerPixel;

          vec2 p = vec2(mod(along / Scale, DASH_PERIOD) - DASH_PERIOD * .5, vAcross / Scale);
          float d = length(vec2(max(abs(p.x) - DASH_HALF_LENGTH, 0.), p.y));
          vec3 color = mix(BORDER, LINE, 1. - smoothstep(1.9, 2.7, d));
          float alpha = 1. - smoothstep(3.7, 4.5, d);

          if (total > ARROW_MIN_LENGTH) {
            float y = abs(vAcross);
            float arrow = max(abs(along - total * .5 + y * .9 - 3.), (y - 5.5) * 1.2);
            float arrowAlpha = 1. - smoothstep(4., 4.9, arrow);
            color = mix(color, mix(BORDER, LINE, 1. - smoothstep(1.8, 2.5, arrow)), arrowAlpha);
            alpha = max(alpha, arrowAlpha);
          }

          gl_FragColor = vec4(color, alpha * Opacity);
        }
      `,
      uniforms: {
        ...this.sharedUniforms,
        Length: { value: length },
        Opacity: { value: age === 0 ? 1 : age < RECENT_LEGS ? 0.85 : 0.3 },
        Scale: { value: age === 0 ? 1.15 : age < RECENT_LEGS ? 0.9 : 0.7 }
      },
      transparent: true,
      depthTest: false
    })

    const leg = new Mesh(geo, mat)
    leg.frustumCulled = false

    return leg
  }

  createStops (points) {
    const positions = []
    const corners = []
    const sizes = []
    const opacities = []
    const indices = []

    points.forEach(({ x, y }, i) => {
      const age = points.length - 1 - i

      for (const corner of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        positions.push(x, y, 1)
        corners.push(...corner)
        sizes.push(age === 0 ? 11 : age <= RECENT_LEGS ? 8.5 : 6)
        opacities.push(age <= RECENT_LEGS ? 1 : 0.75)
      }

      const k = i * 4
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    })

    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geo.setAttribute('corner', new BufferAttribute(new Float32Array(corners), 2))
    geo.setAttribute('size', new BufferAttribute(new Float32Array(sizes), 1))
    geo.setAttribute('opacity', new BufferAttribute(new Float32Array(opacities), 1))
    geo.setIndex(indices)

    const mat = new ShaderMaterial({
      // language=GLSL
      vertexShader: `
        attribute vec2 corner;
        attribute float size;
        attribute float opacity;

        uniform float Height;

        varying vec2 vOffset;
        varying float vSize;
        varying float vOpacity;

        void main() {
          vOffset = corner * (size + 6.);
          vSize = size;
          vOpacity = opacity;

          vec2 pixel = vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * 2. / Height;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.xy += vOffset * pixel * gl_Position.w;
        }
      `,
      // The gems of the timeline, language=GLSL
      fragmentShader: `
        ${colors}

        varying vec2 vOffset;
        varying float vSize;
        varying float vOpacity;

        void main() {
          float d = abs(vOffset.x) + abs(vOffset.y);

          vec3 top = vOffset.x > 0. ? vec3(0.773, 0.867, 0.957) : vec3(0.878, 0.937, 0.988);
          vec3 bottom = vOffset.x > 0. ? vec3(0.616, 0.761, 0.925) : vec3(0.82, 0.894, 0.965);
          vec3 color = vOffset.y > 0. ? top : bottom;
          color = mix(color, vec3(0.13, 0.55, 0.88), smoothstep(vSize * .55, vSize, d) * .45);
          color = mix(color, BORDER, smoothstep(vSize - .4, vSize + .4, d));

          gl_FragColor = vec4(color, (1. - smoothstep(vSize + 2.6, vSize + 3.6, d)) * vOpacity);
        }
      `,
      uniforms: this.sharedUniforms,
      transparent: true,
      depthTest: false
    })

    const stops = new Mesh(geo, mat)
    stops.frustumCulled = false

    return stops
  }

  update (camera, height) {
    const distance = camera.position.z / Math.abs(camera.getWorldDirection(new Vector3()).z)

    this.sharedUniforms.UnitsPerPixel.value = 2 * distance / (camera.projectionMatrix.elements[5] * height)
    this.sharedUniforms.Height.value = height
  }
}
