// Tag-Nacht-Wechsel: Sonnen- und Mondbahn für Coepenicks Breitengrad,
// physikalischer Tageshimmel mit Wolken, Dämmerung, Sterne, Mond,
// dazu passende Beleuchtung, Dunst und Belichtung.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { smoothstep } from './noise.js';

const LATITUDE = THREE.MathUtils.degToRad(52.45);
const SUN_DECLINATION = THREE.MathUtils.degToRad(15); // spätes Frühjahr
const MOON_DECLINATION = THREE.MathUtils.degToRad(-6);

/** Richtung eines Gestirns. x = Osten, y = oben, z = Süden. */
function celestialDirection(hours, declination, out) {
  const h = ((hours - 12) / 24) * Math.PI * 2;
  const east = -Math.cos(declination) * Math.sin(h);
  const up = Math.sin(LATITUDE) * Math.sin(declination) + Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(h);
  const north = Math.cos(LATITUDE) * Math.sin(declination) - Math.sin(LATITUDE) * Math.cos(declination) * Math.cos(h);
  return out.set(east, up, -north).normalize();
}

/** Stückweise lineare Kurve über der Sonnenhöhe (Sinus des Höhenwinkels). */
function ramp(keys, x, out) {
  let i = 0;
  while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
  const [x0, a] = keys[i];
  const [x1, b] = keys[i + 1];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  if (typeof a === 'number') return a + (b - a) * t;
  return out.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

// Stützstellen: tiefe Nacht · Dämmerung · Horizont · goldene Stunde · heller Tag
const SUN_COLOR = [[-0.02, [1.0, 0.36, 0.12]], [0.06, [1.0, 0.55, 0.28]], [0.2, [1.0, 0.82, 0.62]], [0.5, [1.0, 0.96, 0.9]]];
const HEMI_SKY = [[-0.25, [0.13, 0.2, 0.42]], [-0.05, [0.3, 0.32, 0.5]], [0.05, [0.85, 0.62, 0.5]], [0.2, [0.8, 0.86, 1.0]], [0.5, [0.75, 0.86, 1.0]]];
const HEMI_GROUND = [[-0.25, [0.03, 0.04, 0.07]], [-0.05, [0.1, 0.09, 0.1]], [0.05, [0.3, 0.22, 0.16]], [0.3, [0.42, 0.36, 0.26]]];
const HEMI_INTENSITY = [[-0.25, 0.45], [-0.05, 0.85], [0.05, 1.1], [0.3, 1.9]];
const FOG_COLOR = [[-0.25, [0.012, 0.02, 0.045]], [-0.08, [0.07, 0.08, 0.15]], [0.0, [0.3, 0.24, 0.26]], [0.08, [0.56, 0.46, 0.42]], [0.22, [0.76, 0.82, 0.9]], [0.5, [0.78, 0.86, 0.95]]];
const FOG_DENSITY = [[-0.25, 0.0022], [-0.02, 0.003], [0.08, 0.0026], [0.25, 0.0022], [0.5, 0.0019]];
const EXPOSURE = [[-0.25, 0.95], [-0.05, 0.9], [0.05, 0.62], [0.3, 0.5]];
// Bloom nur für wirklich Helles: tags Sonne und Glitzern, nachts Fenster, Mond und Sterne
const BLOOM_THRESHOLD = [[-0.25, 0.9], [-0.06, 1.2], [0.0, 4.0], [0.1, 8.0]];
const RAYLEIGH = [[-0.05, 3.2], [0.08, 2.6], [0.3, 1.3], [0.5, 1.1]];
const TURBIDITY = [[-0.05, 7], [0.1, 5.5], [0.35, 3.2]];


const domeVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const domeFragment = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform mat3 uStarRotation;
  uniform float uNight;
  uniform float uDusk;
  uniform float uMoonDisc;
  uniform float uTime;
  varying vec3 vDir;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash13(vec3(i, 1.0));
    float b = hash13(vec3(i + vec2(1.0, 0.0), 1.0));
    float c = hash13(vec3(i + vec2(0.0, 1.0), 1.0));
    float d = hash13(vec3(i + vec2(1.0, 1.0), 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  vec3 starLayer(vec3 dir, float density, float cells) {
    vec3 p = dir * cells;
    vec3 id = floor(p);
    float h = hash13(id);
    if (h > density) return vec3(0.0);
    vec3 offset = (hash33(id) - 0.5) * 0.6;
    float dist = length(fract(p) - 0.5 - offset);
    float brightness = pow(hash13(id + 7.0), 5.0) * 3.0 + 0.25;
    float twinkle = 0.8 + 0.2 * sin(uTime * (1.5 + 5.0 * h / density) + h * 400.0);
    float core = smoothstep(0.11, 0.0, dist);
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.88, 0.7), hash13(id + 3.0));
    return tint * core * core * brightness * twinkle;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    float aboveHorizon = smoothstep(-0.02, 0.12, dir.y);

    // Nachthimmel mit Sternen und Milchstraße
    vec3 night = mix(vec3(0.02, 0.034, 0.075), vec3(0.004, 0.008, 0.024), pow(max(up, 1e-4), 0.45));
    vec3 starDir = uStarRotation * dir;
    // kein pow(): mit negativer Basis ist es undefiniert und liefert auf vielen Grafikkarten NaN
    float along = dot(starDir, normalize(vec3(0.35, 0.25, 0.9)));
    float band = exp(-along * along * 18.0);
    float cloudy = noise2(starDir.xy * 6.0 + starDir.z * 3.0) * 0.6 + noise2(starDir.zx * 14.0) * 0.4;
    night += vec3(0.022, 0.026, 0.045) * band * cloudy * aboveHorizon;
    vec3 stars = starLayer(starDir, 0.07 + band * 0.07, 190.0) + starLayer(starDir, 0.05, 90.0) * 1.6;
    night += stars * aboveHorizon;

    // Mond: Scheibe mit Maria und weichem Hof
    float toMoon = dot(dir, uMoonDir);
    float radius = 0.021;
    vec3 side = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
    vec2 muv = vec2(dot(dir, side), dot(dir, cross(side, uMoonDir))) / radius;
    float disc = smoothstep(cos(radius), cos(radius * 0.9), toMoon);
    float maria = 0.62 + 0.38 * smoothstep(0.3, 0.75, noise2(muv * 1.6 + 4.0) * 0.65 + noise2(muv * 4.5) * 0.35);
    float limb = sqrt(max(1.0 - dot(muv, muv) * 0.8, 0.0));
    float halo = pow(max(toMoon, 0.0), 900.0) * 0.35 + pow(max(toMoon, 0.0), 60.0) * 0.05;
    float moonUp = smoothstep(-0.03, 0.05, uMoonDir.y);
    night += vec3(0.95, 0.97, 1.0) * (disc * maria * limb * 2.0 * uMoonDisc + halo) * moonUp;

    // Dämmerung: Glut über dem Horizont in Richtung der Sonne
    vec2 sunAzimuth = normalize(uSunDir.xz + 1e-5);
    float toward = clamp(0.5 + 0.5 * dot(normalize(dir.xz + 1e-5), sunAzimuth), 0.0, 1.0);
    vec3 dusk = vec3(1.0, 0.42, 0.14) * exp(-up * 7.0) * pow(toward, 3.0) * 0.55
              + vec3(0.55, 0.3, 0.4) * exp(-up * 3.0) * pow(toward, 1.5) * 0.12
              + vec3(0.05, 0.085, 0.2) * (1.0 - up * 0.55);

    gl_FragColor = vec4(night * uNight + dusk * uDusk, 1.0);
  }
`;

export class DayNight {
  /**
   * @param scene Szene, in die Himmel und Lichter eingefügt werden
   * @param renderer wird für die Belichtung gebraucht
   * @param shadowMapSize Kantenlänge der Schattenkarte
   */
  constructor(scene, renderer, shadowMapSize = 4096) {
    this.scene = scene;
    this.renderer = renderer;
    this.hours = 9;
    this.elapsed = 0;

    this.sunDirection = new THREE.Vector3();
    this.moonDirection = new THREE.Vector3();
    /** Richtung, Farbe und Stärke der Hauptlichtquelle (Sonne oder Mond). */
    this.keyDirection = new THREE.Vector3(0, 1, 0);
    this.keyColor = new THREE.Color();
    /** Grobes Umgebungslicht, z. B. für Schaum und Trübung im Wasser. */
    this.light = new THREE.Color();
    /** 0 am Tag, 1 in tiefer Nacht. */
    this.night = 0;
    /** Helligkeit, ab der Bloom einsetzt – hängt von der Tageszeit ab. */
    this.bloomThreshold = 1;

    // Tageshimmel. Die Sonnenscheibe des Originals ist für Bloom viel zu hell.
    this.sky = new Sky();
    const fragment = Sky.SkyShader.fragmentShader;
    const dimmed = fragment
      .replace('760.0 * sundisc', '0.55 * sundisc')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( min( texColor, vec3( 7.0 ) ), 1.0 );');
    if (!dimmed.includes('0.55 * sundisc') || !dimmed.includes('vec3( 7.0 )')) {
      console.warn('Sky-Shader hat sich geändert: Sonnenhelligkeit nicht begrenzt');
    }
    this.sky.material.fragmentShader = dimmed;
    this.sky.scale.setScalar(4000);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.sky.userData.noAO = true;
    const su = this.sky.material.uniforms;
    su.mieCoefficient.value = 0.0025;
    su.mieDirectionalG.value = 0.9;
    su.cloudCoverage.value = 0.38;
    su.cloudDensity.value = 0.5;
    su.cloudElevation.value = 0.45;
    scene.add(this.sky);

    // Nachthimmel und Dämmerung, additiv über dem Tageshimmel
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 48, 24),
      new THREE.ShaderMaterial({
        name: 'Nachthimmel',
        vertexShader: domeVertex,
        fragmentShader: domeFragment,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uSunDir: { value: this.sunDirection },
          uMoonDir: { value: this.moonDirection },
          uStarRotation: { value: new THREE.Matrix3() },
          uNight: { value: 0 },
          uDusk: { value: 0 },
          uMoonDisc: { value: 1 },
          uTime: { value: 0 },
        },
      }),
    );
    this.dome.renderOrder = -9;
    this.dome.frustumCulled = false;
    this.dome.userData.noAO = true;
    scene.add(this.dome);

    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    scene.add(this.hemisphere);

    this.key = new THREE.DirectionalLight(0xffffff, 1);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    Object.assign(this.key.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 10, far: 700 });
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.12;
    scene.add(this.key, this.key.target);

    scene.fog = new THREE.FogExp2(0xffffff, 0.002);
    this._color = new THREE.Color();
    this._axis = new THREE.Vector3(0, Math.sin(LATITUDE), -Math.cos(LATITUDE));
    this._rotation = new THREE.Matrix4();
    this.setTime(this.hours);
  }

  setTime(hours) {
    this.hours = ((hours % 24) + 24) % 24;
    this._apply();
  }

  /** @param dt vergangene Echtzeit in Sekunden, @param hoursPerSecond Spielgeschwindigkeit */
  update(dt, hoursPerSecond, focus, camera) {
    this.elapsed += dt;
    this.hours = (this.hours + dt * hoursPerSecond) % 24;
    this._apply();

    this.sky.position.copy(camera.position);
    this.dome.position.copy(camera.position);
    this.key.target.position.copy(focus);
    this.key.position.copy(focus).addScaledVector(this.keyDirection, 320);
    this.sky.material.uniforms.time.value = this.elapsed + this.hours * 240;
    this.dome.material.uniforms.uTime.value = this.elapsed;
  }

  _apply() {
    celestialDirection(this.hours, SUN_DECLINATION, this.sunDirection);
    celestialDirection(this.hours + 12.6, MOON_DECLINATION, this.moonDirection);
    const alt = this.sunDirection.y;
    const c = this._color;

    this.night = 1 - smoothstep(-0.16, 0.0, alt);
    const dusk = smoothstep(-0.3, -0.03, alt) * (1 - smoothstep(-0.03, 0.12, alt));

    // Hauptlicht: Sonne, solange sie über dem Horizont steht, sonst der Mond
    const sunStrength = smoothstep(-0.02, 0.22, alt) * 3.0;
    const moonStrength = smoothstep(0.0, 0.2, this.moonDirection.y) * this.night * 0.55;
    if (alt > -0.02) {
      this.keyDirection.copy(this.sunDirection);
      this.key.color.copy(ramp(SUN_COLOR, alt, c));
      this.key.intensity = sunStrength;
    } else {
      this.keyDirection.copy(this.moonDirection);
      this.key.color.setRGB(0.5, 0.66, 1.0);
      this.key.intensity = moonStrength;
    }
    // Nie ganz flach einfallen lassen, sonst werden die Schatten endlos lang
    if (this.keyDirection.y < 0.06) this.keyDirection.setY(0.06).normalize();
    this.keyColor.copy(this.key.color).multiplyScalar(this.key.intensity);

    this.hemisphere.color.copy(ramp(HEMI_SKY, alt, c));
    this.hemisphere.groundColor.copy(ramp(HEMI_GROUND, alt, c));
    this.hemisphere.intensity = ramp(HEMI_INTENSITY, alt);
    this.light
      .copy(this.hemisphere.color)
      .multiplyScalar(this.hemisphere.intensity * 0.7)
      .add(c.copy(this.keyColor).multiplyScalar(0.55 * Math.max(this.keyDirection.y, 0)));

    this.scene.fog.color.copy(ramp(FOG_COLOR, alt, c));
    this.scene.fog.density = ramp(FOG_DENSITY, alt);
    this.renderer.toneMappingExposure = ramp(EXPOSURE, alt);
    this.bloomThreshold = ramp(BLOOM_THRESHOLD, alt);

    const su = this.sky.material.uniforms;
    su.sunPosition.value.copy(this.sunDirection);
    su.rayleigh.value = ramp(RAYLEIGH, alt);
    su.turbidity.value = ramp(TURBIDITY, alt);

    const du = this.dome.material.uniforms;
    du.uNight.value = this.night;
    du.uDusk.value = dusk;
    // Sternhimmel dreht sich um die Himmelsachse (zeigt nach Norden, um den Breitengrad geneigt)
    this._rotation.makeRotationAxis(this._axis, (-this.hours / 24) * Math.PI * 2);
    du.uStarRotation.value.setFromMatrix4(this._rotation);
  }

  /** Schattenkarte: Kantenlänge und Weichheit. Eine neue Größe wird beim nächsten Bild angelegt. */
  setShadowQuality(size, radius) {
    const shadow = this.key.shadow;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    shadow.radius = radius;
  }

  /**
   * Sonnen- und Mondscheibe ein- oder ausblenden. In der Wasserspiegelung
   * stören sie: klein und sehr hell zerfallen sie zu groben Flecken.
   */
  showDiscs(visible) {
    this.sky.material.uniforms.showSunDisc.value = visible ? 1 : 0;
    this.dome.material.uniforms.uMoonDisc.value = visible ? 1 : 0;
  }

  /** Uhrzeit als "HH:MM". */
  get clock() {
    const total = Math.floor(this.hours * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }
}
