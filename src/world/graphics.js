// Bildaufbau und Grafikeinstellungen. Die Szene läuft durch eine Kette von
// Durchgängen; welche davon arbeiten und wie fein, legen die Einstellungen fest
// (src/settings.ts). Alles lässt sich im laufenden Spiel umschalten:
//
//   Szene (MSAA) → Zahlenwächter → Umgebungsverdeckung (GTAO) → Lichtschein
//   → Tonwertabbildung und sRGB → Farbgebung → FXAA oder SMAA
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** Schattenkarte je Stufe: Kantenlänge und Weichheit (Radius der Abtastung in Texeln) */
const SHADOWS = {
  niedrig: { size: 1024, radius: 1 },
  mittel: { size: 2048, radius: 1.5 },
  hoch: { size: 4096, radius: 2 },
  ultra: { size: 8192, radius: 2.6 },
};
/** Mehrfachabtastung je Kantenglättung */
const SAMPLES = { aus: 0, fxaa: 0, smaa: 0, msaa4: 4, msaa8: 8, msaa8smaa: 8 };
/** Obergrenze der gerenderten Bildpunkte (etwa 4K mal 2,25), damit Supersampling nicht entgleist */
const MAX_PIXELS = 18.7e6;

// Wächter: Ein einzelner Bildpunkt ohne gültigen Wert (NaN, unendlich) würde vom
// Bloom zu großen dunklen Rechtecken verschmiert. Solche Punkte werden schwarz.
const GUARD = {
  name: 'Zahlenwaechter',
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      if (any(isnan(color)) || any(isinf(color))) color = vec3(0.0);
      gl_FragColor = vec4(clamp(color, 0.0, 60000.0), 1.0);
    }
  `,
};

// Farbgebung nach der Tonwertabbildung (im sRGB-Bild): sanfte S-Kurve, etwas
// mehr Sättigung, kühle Tiefen und warme Lichter, dazu eine leichte Randabdunklung.
const GRADE = {
  name: 'Farbgebung',
  uniforms: {
    tDiffuse: { value: null },
    uAspect: { value: 1 },
    uGain: { value: 1.08 },
    uContrast: { value: 0.14 },
    uSaturation: { value: 1.07 },
    uVignette: { value: 0.28 },
  },
  vertexShader: GUARD.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAspect;
    uniform float uGain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      // leicht aufhellen, damit S-Kurve und Randabdunklung die Tiefen nicht zulaufen lassen
      vec3 color = clamp(texel.rgb * uGain, 0.0, 1.0);
      color = mix(color, color * color * (3.0 - 2.0 * color), uContrast);
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      color += vec3(0.018, 0.008, -0.014) * luma + vec3(-0.008, 0.0, 0.012) * (1.0 - luma);
      vec2 offset = (vUv - 0.5) * vec2(uAspect, 1.0);
      float edge = smoothstep(0.35, 1.05, length(offset));
      color *= 1.0 - uVignette * edge * edge;
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), texel.a);
    }
  `,
};

/** GTAO, das Himmel und Wasser auslässt und auf Wunsch in halber Auflösung rechnet */
class SceneAO extends GTAOPass {
  constructor(scene, camera) {
    super(scene, camera, 4, 4);
    this.scale = 0.5;
  }

  setSize(width, height) {
    super.setSize(Math.max(1, Math.round(width * this.scale)), Math.max(1, Math.round(height * this.scale)));
  }

  _overrideVisibility() {
    super._overrideVisibility();
    this.scene.traverse((object) => {
      if (object.userData.noAO && object.visible) {
        object.visible = false;
        this._visibilityCache.push(object);
      }
    });
  }
}

export class Graphics {
  /**
   * @param renderer WebGLRenderer
   * @param scene, camera Szene und Kamera
   * @param dayNight Himmel und Licht (Schatten, Himmelslicht)
   * @param river Fluss (Spiegelung)
   */
  constructor(renderer, scene, camera, dayNight, river) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.dayNight = dayNight;
    this.river = river;
    this.current = null;
    this.ratio = 1;
    /** wird nach jeder Größenänderung mit dem Zeichenpuffer aufgerufen */
    this.onResize = null;

    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new ShaderPass(GUARD));
    this.ao = new SceneAO(scene, camera);
    // Radius in Metern: groß genug für Mauerfüße, Dachüberstände und Marktstände
    this.ao.updateGtaoMaterial({ radius: 3.5, distanceExponent: 1.4, thickness: 2.5, scale: 1.0, samples: 12 });
    this.ao.updatePdMaterial({ radius: 6, rings: 2, samples: 12 });
    this.ao.blendIntensity = 1;
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.6, 1.3);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.fxaa);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
  }

  /** Übernimmt die Grafikeinstellungen (src/settings.ts); ändert nur, was sich geändert hat. */
  apply(settings) {
    const before = this.current ?? {};
    const next = { ...settings };
    this.current = next;
    const capabilities = this.renderer.capabilities;

    const aa = next.kantenglaettung;
    this.fxaa.enabled = aa === 'fxaa';
    this.smaa.enabled = aa === 'smaa' || aa === 'msaa8smaa';
    const samples = Math.min(SAMPLES[aa] ?? 0, capabilities.maxSamples ?? 4);
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (target.samples === samples) continue;
      target.samples = samples;
      target.dispose(); // wird beim nächsten Bild mit der neuen Abtastung angelegt
    }

    if (next.schatten !== before.schatten) {
      const { size, radius } = SHADOWS[next.schatten];
      this.dayNight.setShadowQuality(Math.min(size, capabilities.maxTextureSize), radius);
    }

    this.ao.enabled = next.verdeckung !== 'aus';
    const aoScale = next.verdeckung === 'fein' ? 1 : 0.5;
    if (this.ao.scale !== aoScale) this.ao.scale = aoScale;
    this.ao.updateGtaoMaterial({ samples: next.verdeckung === 'fein' ? 16 : 10 });

    this.bloom.enabled = next.lichtschein;
    this.grade.enabled = next.filmisch;
    this.river.reflectionScale = next.wasser === 'fein' ? 1 : 0.5;

    // Auflösung und alles, was an der Bildgröße hängt
    this.resize();
  }

  /** Nach Größenänderung des Fensters oder der Auflösung aufrufen. */
  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const share = (this.current?.aufloesung ?? 100) / 100;
    let ratio = window.devicePixelRatio * share;
    ratio = Math.min(ratio, Math.sqrt(MAX_PIXELS / (width * height)));
    ratio = Math.min(ratio, this.renderer.capabilities.maxTextureSize / Math.max(width, height));
    this.ratio = Math.max(0.35, ratio);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(width, height);
    this.grade.uniforms.uAspect.value = width / height;
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.river.setSize(buffer.x, buffer.y);
    this.onResize?.(buffer);
    return buffer;
  }

  /** Was gerade tatsächlich läuft (für das Optionsfenster): Bildgröße, Abtastung, Schattenkarte */
  info() {
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    return {
      width: buffer.x,
      height: buffer.y,
      samples: this.composer.renderTarget1.samples,
      shadow: this.dayNight.key.shadow.mapSize.x,
      maxSamples: this.renderer.capabilities.maxSamples,
    };
  }

  render() {
    this.bloom.threshold = this.dayNight.bloomThreshold;
    this.renderer.shadowMap.needsUpdate = true;
    this.river.renderPasses(this.renderer, this.scene, this.camera, this.dayNight);
    this.composer.render();
  }
}
