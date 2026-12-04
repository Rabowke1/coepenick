// Fluss: ein Band entlang der Flussmitte mit eigenem Shader.
//  - ebene Spiegelung (zweite Kamera unter der Wasserfläche)
//  - Lichtbrechung und Tiefenfärbung aus Farb- und Tiefenbild der Szene
//  - Strömung in Bandkoordinaten, in der Mitte schneller als am Ufer
//  - Ufergischt, Treibschaum, Glitzern von Sonne und Mond
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { riverPath, WATER_LEVEL } from './terrain.js';

const HALF_WIDTH = 27;
const ACROSS_SEGMENTS = 12;

/** Kachelbare Wellentextur: RG = Neigung, B = Höhe. */
function makeWaveTexture(size = 512, seed = 7) {
  const rng = mulberry32(seed);
  const waves = [];
  while (waves.length < 56) {
    const kx = Math.round((rng() * 2 - 1) * 26);
    const ky = Math.round((rng() * 2 - 1) * 26);
    const k = Math.hypot(kx, ky);
    if (k < 2 || k > 26) continue;
    waves.push({ kx, ky, amp: (0.6 + 0.8 * rng()) / k ** 1.35, phase: rng() * Math.PI * 2 });
  }
  const height = new Float32Array(size * size);
  const slopeX = new Float32Array(size * size);
  const slopeY = new Float32Array(size * size);
  const step = (Math.PI * 2) / size;
  for (const { kx, ky, amp, phase } of waves) {
    for (let y = 0; y < size; y++) {
      const row = ky * y * step + phase;
      for (let x = 0; x < size; x++) {
        const arg = kx * x * step + row;
        const i = y * size + x;
        const c = Math.cos(arg) * amp;
        height[i] += Math.sin(arg) * amp;
        slopeX[i] += c * kx;
        slopeY[i] += c * ky;
      }
    }
  }
  let maxH = 0;
  let sumSq = 0;
  for (let i = 0; i < height.length; i++) {
    maxH = Math.max(maxH, Math.abs(height[i]));
    sumSq += slopeX[i] ** 2 + slopeY[i] ** 2;
  }
  const slopeScale = 0.28 / Math.sqrt(sumSq / height.length);
  const data = new Uint8Array(size * size * 4);
  const pack = (v) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let i = 0; i < height.length; i++) {
    data[i * 4] = pack(slopeX[i] * slopeScale);
    data[i * 4 + 1] = pack(slopeY[i] * slopeScale);
    data[i * 4 + 2] = pack(height[i] / maxH);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function buildRibbon() {
  const { points, tangents, lengths } = riverPath;
  const rows = points.length;
  const cols = ACROSS_SEGMENTS + 1;
  const position = new Float32Array(rows * cols * 3);
  const ribbon = new Float32Array(rows * cols * 2); // quer (-1..1), längs (Meter)
  const flow = new Float32Array(rows * cols * 2); // Fließrichtung in xz
  let p = 0;
  let q = 0;
  for (let i = 0; i < rows; i++) {
    const c = points[i];
    const t = tangents[i];
    for (let j = 0; j < cols; j++) {
      const u = (j / ACROSS_SEGMENTS) * 2 - 1;
      position[p++] = c.x - t.z * u * HALF_WIDTH;
      position[p++] = WATER_LEVEL;
      position[p++] = c.z + t.x * u * HALF_WIDTH;
      ribbon[q] = u;
      ribbon[q + 1] = lengths[i];
      flow[q] = t.x;
      flow[q + 1] = t.z;
      q += 2;
    }
  }
  const index = new Uint32Array((rows - 1) * ACROSS_SEGMENTS * 6);
  let k = 0;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < ACROSS_SEGMENTS; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index[k++] = a; index[k++] = b; index[k++] = c;
      index[k++] = b; index[k++] = d; index[k++] = c;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aRibbon', new THREE.BufferAttribute(ribbon, 2));
  geometry.setAttribute('aFlow', new THREE.BufferAttribute(flow, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

const vertexShader = /* glsl */ `
  attribute vec2 aRibbon;
  attribute vec2 aFlow;
  uniform mat4 uTextureMatrix;
  varying vec3 vWorld;
  varying vec4 vRefl;
  varying vec2 vRibbon;
  varying vec2 vFlow;
  varying float vViewZ;
  #include <fog_pars_vertex>

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vRefl = uTextureMatrix * world;
    vRibbon = aRibbon;
    vFlow = aFlow;
    vec4 mvPosition = viewMatrix * world;
    vViewZ = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uWaves;
  uniform sampler2D uReflection;
  uniform sampler2D uRefraction;
  uniform sampler2D uDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uTime;
  uniform float uHalfWidth;
  uniform float uFlowSpeed;
  uniform float uChop;
  uniform float uGlint;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uLight;
  uniform vec3 uCamRight;
  uniform vec3 uCamForward;

  varying vec3 vWorld;
  varying vec4 vRefl;
  varying vec2 vRibbon;
  varying vec2 vFlow;
  varying float vViewZ;

  #include <common>
  #include <packing>
  #include <fog_pars_fragment>

  float sceneDepth(vec2 uv) {
    return -perspectiveDepthToViewZ(texture2D(uDepth, uv).x, uNear, uFar);
  }

  // Strömung ohne Verzerrung: zwei Phasen, die abwechselnd ein- und ausblenden.
  vec3 flowLayer(vec2 p, float speed, float scale, float cycle, vec2 offset) {
    float t = uTime / cycle;
    float ph0 = fract(t);
    float ph1 = fract(t + 0.5);
    float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
    vec2 uv0 = (p - vec2(0.0, speed * cycle * (ph0 - 0.5))) * scale + offset;
    vec2 uv1 = (p - vec2(0.0, speed * cycle * (ph1 - 0.5))) * scale + offset + vec2(0.41, 0.73);
    return mix(texture2D(uWaves, uv1).rgb, texture2D(uWaves, uv0).rgb, w0);
  }

  void main() {
    float across = vRibbon.x;
    vec2 p = vec2(across * uHalfWidth, vRibbon.y);
    float speed = uFlowSpeed * (1.0 - 0.6 * across * across);

    vec3 swell = flowLayer(p, speed, 1.0 / 17.0, 9.0, vec2(0.0));
    vec3 ripple = flowLayer(p, speed * 1.15, 1.0 / 6.0, 5.0, vec2(0.3, 0.6));
    vec3 wind = texture2D(uWaves, vWorld.xz / 2.7 + uTime * vec2(0.05, 0.035)).rgb;
    // Böen: großräumig wechseln glatte und gekräuselte Flächen
    float gust = texture2D(uWaves, vWorld.xz / 95.0 + uTime * vec2(0.004, 0.006)).b;
    float chop = uChop * mix(0.4, 1.3, smoothstep(0.35, 0.7, gust));

    vec2 T = normalize(vFlow);
    vec2 B = vec2(-T.y, T.x);
    vec2 sr = (swell.rg - 0.5) * 1.8 + (ripple.rg - 0.5) * 1.3;
    vec2 slope = (B * sr.x + T * sr.y + (wind.rg - 0.5) * 0.7) * chop;
    slope /= 1.0 + vViewZ * 0.0035; // in der Ferne ruhiger, gegen Flimmern

    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 Nsoft = normalize(vec3(-slope.x * 0.3, 1.0, -slope.y * 0.3));
    vec3 V = normalize(cameraPosition - vWorld);
    float fresnel = 0.02 + 0.98 * pow(clamp(1.0 - dot(Nsoft, V), 0.0, 1.0), 5.0);

    // Blick durch das Wasser: gebrochen, mit der Tiefe gefärbt
    vec2 screenUv = gl_FragCoord.xy / uResolution;
    float behind = sceneDepth(screenUv);
    float thickness = max(behind - vViewZ, 0.0);
    vec2 refrUv = screenUv + slope * 0.05 * clamp(thickness, 0.0, 1.5) / (1.0 + vViewZ * 0.03);
    float behind2 = sceneDepth(refrUv);
    if (behind2 < vViewZ) { refrUv = screenUv; behind2 = behind; }
    float path = max(behind2 - vViewZ, 0.0);
    vec3 absorb = exp(-path * vec3(0.5, 0.3, 0.55));
    vec3 body = texture2D(uRefraction, refrUv).rgb * absorb
              + vec3(0.04, 0.07, 0.045) * uLight * (1.0 - absorb.g);

    // Spiegelung, senkrecht stärker verwischt als waagerecht
    vec2 reflOffset = vec2(dot(slope, uCamRight.xz), dot(slope, uCamForward.xz) * 2.6)
                    * 0.045 * clamp(26.0 / vViewZ, 0.12, 1.0);
    vec3 reflection = texture2D(uReflection, vRefl.xy / vRefl.w + reflOffset).rgb;

    vec3 color = mix(body, reflection, fresnel);

    // Glitzern von Sonne oder Mond
    vec3 H = normalize(V + uKeyDir);
    float glint = pow(max(dot(N, H), 0.0), 260.0) * uGlint;
    color += uKeyColor * glint * smoothstep(0.0, 0.1, uKeyDir.y);

    // Gischt am Ufer und treibende Schaumfetzen
    float shore = 1.0 - smoothstep(0.03, 0.7, path);
    float foamNoise = ripple.b * 0.6 + wind.b * 0.4;
    float foam = smoothstep(0.64 - shore * 0.45, 0.82 - shore * 0.3, foamNoise) * shore * 0.85;
    foam += smoothstep(0.83, 0.97, swell.b * 0.5 + ripple.b * 0.5) * 0.09;
    color = mix(color, uLight * 0.26, clamp(foam, 0.0, 1.0));

    gl_FragColor = vec4(color, smoothstep(0.0, 0.1, thickness));
    #include <fog_fragment>
  }
`;

export class River {
  constructor() {
    /** Spiegelung in halber (0.5) oder voller (1) Auflösung des Bildes */
    this.reflectionScale = 0.5;
    const targetOptions = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.reflectionTarget = new THREE.WebGLRenderTarget(4, 4, targetOptions);
    this.refractionTarget = new THREE.WebGLRenderTarget(4, 4, targetOptions);
    this.refractionTarget.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);

    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    // Unter Wasser liegendes wird in der Spiegelung abgeschnitten (kleiner Überstand gegen Lücken).
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_LEVEL + 0.12);

    this.material = new THREE.ShaderMaterial({
      name: 'Fluss',
      vertexShader,
      fragmentShader,
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uWaves: { value: null },
          uReflection: { value: null },
          uRefraction: { value: null },
          uDepth: { value: null },
          uTextureMatrix: { value: new THREE.Matrix4() },
          uResolution: { value: new THREE.Vector2(1, 1) },
          uNear: { value: 0.5 },
          uFar: { value: 1000 },
          uTime: { value: 0 },
          uHalfWidth: { value: HALF_WIDTH },
          uFlowSpeed: { value: 0.9 },
          uChop: { value: 1 },
          uGlint: { value: 2.2 },
          uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
          uKeyColor: { value: new THREE.Color(1, 1, 1) },
          uLight: { value: new THREE.Color(1, 1, 1) },
          uCamRight: { value: new THREE.Vector3(1, 0, 0) },
          uCamForward: { value: new THREE.Vector3(0, 0, -1) },
        },
      ]),
    });
    const u = this.material.uniforms;
    u.uWaves.value = makeWaveTexture();
    u.uReflection.value = this.reflectionTarget.texture;
    u.uRefraction.value = this.refractionTarget.texture;
    u.uDepth.value = this.refractionTarget.depthTexture;
    u.uTextureMatrix.value = this.textureMatrix;

    this.mesh = new THREE.Mesh(buildRibbon(), this.material);
    // Die Umgebungsverdeckung (GTAO) würde die Wasserfläche verdunkeln; sie bekommt ihr Licht aus Spiegelung und Brechung
    this.mesh.userData.noAO = true;
    this.mesh.name = 'fluss';
    this.mesh.frustumCulled = false;
  }

  /** Größe des Zeichenpuffers in Pixeln. */
  setSize(width, height) {
    this.refractionTarget.setSize(width, height);
    this.reflectionTarget.setSize(Math.ceil(width * this.reflectionScale), Math.ceil(height * this.reflectionScale));
    this.material.uniforms.uResolution.value.set(width, height);
  }

  /** @param env {{ keyDirection: THREE.Vector3, keyColor: THREE.Color, light: THREE.Color, night: number }} */
  update(time, env) {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uKeyDir.value.copy(env.keyDirection);
    u.uKeyColor.value.copy(env.keyColor);
    u.uLight.value.copy(env.light);
    u.uGlint.value = 2.2 + 2.5 * env.night; // Mondlicht ist schwach, soll aber sichtbar glitzern
  }

  /**
   * Rendert Brechungs- und Spiegelbild. Vor dem eigentlichen Bild aufrufen.
   * @param sky optional, mit showDiscs(): Gestirne werden nicht mitgespiegelt
   */
  renderPasses(renderer, scene, camera, sky) {
    const u = this.material.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    const e = camera.matrixWorld.elements;
    u.uCamRight.value.set(e[0], e[1], e[2]);
    u.uCamForward.value.set(-e[8], 0, -e[10]).normalize();

    const previousTarget = renderer.getRenderTarget();
    this.mesh.visible = false;

    // 1. Szene ohne Wasser: Farbe und Tiefe für die Brechung
    renderer.setRenderTarget(this.refractionTarget);
    renderer.clear();
    renderer.render(scene, camera);

    // 2. Szene von unten gespiegelt
    const mirror = this.mirrorCamera;
    const flipY = (v) => v.setY(2 * WATER_LEVEL - v.y);
    const position = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const forward = new THREE.Vector3(-e[8], -e[9], -e[10]);
    const lookAt = flipY(position.clone().add(forward));
    mirror.position.copy(flipY(position.clone()));
    mirror.up.set(e[4], -e[5], e[6]);
    mirror.lookAt(lookAt);
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.textureMatrix
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);

    const previousPlanes = renderer.clippingPlanes;
    renderer.clippingPlanes = [this.clipPlane];
    sky?.showDiscs(false);
    renderer.setRenderTarget(this.reflectionTarget);
    renderer.clear();
    renderer.render(scene, mirror);
    renderer.clippingPlanes = previousPlanes;
    sky?.showDiscs(true);

    renderer.setRenderTarget(previousTarget);
    this.mesh.visible = true;
  }
}
