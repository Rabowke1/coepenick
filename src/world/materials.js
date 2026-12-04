// Texturensätze für die Modelle (docs/GRAFIKPLAN.md, Phase B und C).
//
// Die Modelle tragen nur Materialnamen und flache Farben; hier bekommt jedes
// Material über seinen Namen einen Texturensatz (Grundfarbe, Normalen, Rauheit)
// aus public/textures/ und, wo es passt, Alterung im Shader. Die Grundfarben sind neutral gepackt (tools/texturen.py,
// linearer Mittelwert MEAN): Sie tragen nur die Zeichnung, den Farbton liefert
// weiter die Materialfarbe aus dem Modell oder die Farbe je Haus.
import * as THREE from 'three';

/** linearer Mittelwert der gepackten Grundfarben; die Materialfarbe gleicht ihn aus */
const MEAN = 0.5;

/** Satz → Kantenlänge einer Kachel in Metern und Stärke der Normalen */
const SETS = {
  putz: { meter: 3, normal: 1.5 },
  holz: { meter: 1.5, normal: 2 },
  ziegel: { meter: 3.6, normal: 2.5 }, // größer als in echt, damit die Deckung aus der Spielkamera lesbar bleibt
  stroh: { meter: 2, normal: 1.5 },
  feldstein: { meter: 2.4, normal: 1.5 },
  bretter: { meter: 2, normal: 2.5 },
  backstein: { meter: 2, normal: 2 },
  pflaster: { meter: 2, normal: 1.5 },
  lehm: { meter: 3, normal: 1.5 },
};

/**
 * Materialname im Modell → Satz.
 * quer:  um 90° gedreht (Maserung läuft dann entlang v)
 * alter: Alterung im Shader – 'wand' (Spritzschmutz am Sockel, wolkige Tönung)
 *        oder 'dach' (Moos, vor allem auf der Nordseite; manche Dächer dunkler)
 */
const USE = {
  putz: { set: 'putz', alter: 'wand' },
  fachwerk: { set: 'holz' },
  dachziegel: { set: 'ziegel', alter: 'dach' },
  stroh: { set: 'stroh', alter: 'dach' },
  feldstein: { set: 'feldstein', alter: 'wand' },
  treppenstein: { set: 'feldstein' },
  bretter: { set: 'bretter', alter: 'wand' },
  tuerholz: { set: 'bretter' },
  laden: { set: 'bretter' },
  schindel: { set: 'bretter', alter: 'dach' },
  geruest: { set: 'holz' },
  frischholz: { set: 'holz' },
  eiche: { set: 'holz' },
  stegholz: { set: 'holz' },
  pfahl: { set: 'holz', quer: true },
  karrenholz: { set: 'holz' },
  kahnholz: { set: 'holz' },
  backstein: { set: 'backstein', alter: 'wand' },
  masswerk: { set: 'putz' },
  pflaster: { set: 'pflaster' },
  lehm: { set: 'lehm' },
};

const AGE_VERTEX = /* glsl */ `
  vAlterHoehe = position.y;
  #ifdef USE_INSTANCING
    vAlterHaus = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    vAlterNord = -normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal).z;
  #else
    vAlterHaus = 0.5;
    vAlterNord = -normalize(mat3(modelMatrix) * objectNormal).z;
  #endif
`;
const AGE_COMMON = /* glsl */ `
  varying float vAlterHoehe;
  varying float vAlterHaus;
  varying float vAlterNord;
  float alterZufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float alterRauschen(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(alterZufall(i), alterZufall(i + vec2(1.0, 0.0)), f.x),
               mix(alterZufall(i + vec2(0.0, 1.0)), alterZufall(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float alterWolken(vec2 p) { return 0.6 * alterRauschen(p) + 0.3 * alterRauschen(p * 2.7) + 0.1 * alterRauschen(p * 7.3); }
`;
const AGE_FRAGMENT = {
  // Spritzschmutz: am Boden am stärksten, je Haus verschieden, mit ausgefranstem Rand
  wand: /* glsl */ `
    #ifdef USE_MAP
      float alterW = alterWolken(vMapUv * 2.2 + vAlterHaus * 31.0);
    #else
      float alterW = 0.5;
    #endif
    float alterSockel = smoothstep(1.4 + 1.8 * alterW, 0.2, vAlterHoehe);
    float alterSchmutz = clamp(alterSockel * (0.55 + 0.45 * vAlterHaus) * 1.2, 0.0, 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.42, 0.31), alterSchmutz);
    diffuseColor.rgb *= 0.90 + 0.16 * alterW;
  `,
  // Moos in Flecken, auf der Nordseite mehr; dazu altern manche Dächer dunkler
  dach: /* glsl */ `
    #ifdef USE_MAP
      float alterW = alterWolken(vMapUv * 2.6 + vAlterHaus * 31.0);
    #else
      float alterW = 0.5;
    #endif
    float alterMoos = smoothstep(0.60, 0.80, alterW + 0.14 * vAlterNord + 0.2 * (vAlterHaus - 0.5));
    float alterHell = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.36, 0.13) * (0.35 + 1.3 * alterHell), alterMoos * 0.4);
    diffuseColor.rgb *= (0.82 + 0.24 * vAlterHaus) * (0.92 + 0.14 * alterW);
  `,
};

/** hängt die Alterung an ein Material (einmal, unabhängig von der Texturgröße) */
function age(material, kind) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
${AGE_COMMON}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${AGE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${AGE_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${AGE_FRAGMENT[kind]}`);
  };
  material.customProgramCacheKey = () => `alter-${kind}`;
}

class TextureLibrary {
  constructor() {
    this.loader = new THREE.TextureLoader();
    this.anisotropy = 1;
    this.size = 'aus';
    this.materials = [];
    this.cache = new Map();
  }

  /** nimmt die größte anisotrope Filterung der Grafikkarte */
  init(renderer) {
    this.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  /** Meldet ein Material an; kennt die Bibliothek seinen Namen, trägt es von nun an den Texturensatz. */
  register(material) {
    if (!USE[material.name] || material.map || material.userData.plain) return;
    material.userData.plain = { color: material.color.clone(), roughness: material.roughness };
    if (USE[material.name].alter) age(material, USE[material.name].alter);
    this.materials.push(material);
    this.dress(material);
  }

  /** size: 'aus' oder Kantenlänge 512, 1024, 2048 */
  apply(size) {
    if (size === this.size) return;
    this.size = size;
    const old = this.cache;
    this.cache = new Map();
    for (const material of this.materials) this.dress(material);
    for (const textures of old.values()) for (const texture of Object.values(textures)) texture.dispose();
  }

  textures(use) {
    const key = `${use.set}|${use.quer ? 'quer' : ''}`;
    let entry = this.cache.get(key);
    if (!entry) {
      const load = (kind, srgb) => {
        const texture = this.loader.load(`${import.meta.env.BASE_URL}textures/${use.set}_${kind}_${this.size}.webp`);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.flipY = false; // UVs kommen aus glTF
        texture.repeat.setScalar(1 / SETS[use.set].meter);
        if (use.quer) texture.rotation = Math.PI / 2;
        texture.anisotropy = this.anisotropy;
        if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
      };
      entry = { map: load('farbe', true), normalMap: load('normal', false), roughnessMap: load('rauheit', false) };
      this.cache.set(key, entry);
    }
    return entry;
  }

  dress(material) {
    const use = USE[material.name];
    const { color, roughness } = material.userData.plain;
    if (this.size === 'aus') {
      material.map = material.normalMap = material.roughnessMap = null;
      material.color.copy(color);
      material.roughness = roughness;
    } else {
      Object.assign(material, this.textures(use));
      material.color.copy(color).multiplyScalar(1 / MEAN);
      material.roughness = 1; // die Karte trägt den Wert
      material.normalScale.setScalar(SETS[use.set].normal);
    }
    material.needsUpdate = true;
  }
}

export const textureLibrary = new TextureLibrary();
