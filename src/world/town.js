// Stadt aus dem Stadtplan (layout.js): Häuser, Rathaus, Markt, Straßen, Gärten,
// Bewuchs – dazu Leben: Fensterlicht, Schornsteinrauch, Vögel, schaukelnde Kähne.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FITTINGS } from '../sim/workshop.ts';
import { createLayout, HOUSE_MODELS, MARKET, RATHAUS, WELL } from './layout.js';
import { textureLibrary } from './materials.js';
import { heightAt, TOWN_HEIGHT, WATER_LEVEL } from './terrain.js';

const MODELS = [
  ...HOUSE_MODELS.map((name) => `buildings/${name}`), 'buildings/rathaus', 'buildings/tischlerei', 'props/baugeruest',
  'props/marktstand', 'props/brunnen', 'props/kahn', 'props/steg',
  'nature/laubbaum', 'nature/kiefer', 'nature/busch',
  // Ausbau der Tischlerei
  'buildings/tischlerei_meister', 'buildings/werkhalle', 'props/geruest_halle', 'props/geruest_haus', 'props/baustoff',
  ...FITTINGS.map((f) => `ausstattung/${f.id}`),
];
/** Schornstein der Meisterschreinerei (Stufe III) in Modellkoordinaten; das Haus ist höher als in Stufe I */
const MASTER_CHIMNEY = [-0.26, 12.14, -3.02];
const WINDOW_GLOW = new THREE.Color(1.0, 0.56, 0.22).multiplyScalar(3.2);
const SMOKE_PER_CHIMNEY = 12;
/** Farben je Haus: Material im Modell → Feld des Hauses im Stadtplan */
const HOUSE_TINTS = { putz: 'color', dachziegel: 'roof', stroh: 'roof', fachwerk: 'timber', laden: 'shutter', bretter: 'boards' };
/** Höhe des Gerüsts je Hausart gegenüber dem Modell (props/baugeruest, 7,6 m) */
const SCAFFOLD_HEIGHT = { kate: 0.72, handwerkerhaus: 0.92, fachwerkhaus: 1, traufenhaus: 0.92, buergerhaus: 1.35, scheune: 0.85 };
/** Ab diesem Baufortschritt steht das Haus im Gerüst, davor nur Fundament und Baustoff */
const RAISED = 0.35;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** Fenstermaterial, dessen Leuchten je Instanz über das Attribut aGlow gesteuert wird. */
function glowMaterial(base) {
  const material = base.clone();
  material.emissive.copy(WINDOW_GLOW);
  material.emissiveIntensity = 1;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow;');
  };
  material.customProgramCacheKey = () => 'fensterglut';
  return material;
}

/**
 * Stellt ein Modell vielfach auf, ein Zeichenaufruf je Material.
 * items: { position, rotation, scale (Zahl oder [x, y, z]), color, … }
 * tint:  Material, das je Instanz mit item.color gefärbt wird – oder eine Zuordnung
 *        Materialname → Feld von item (etwa { putz: 'color', dachziegel: 'roof' })
 * glow:  Fenster leuchten je Instanz über das Attribut aGlow
 * Liefert { glow, show(i, sichtbar) }; glow ist das Attribut (oder null).
 */
function instantiate(scene, gltf, items, { tint = null, glow = false } = {}) {
  if (items.length === 0) return { glow: null, show() {} };
  const tints = typeof tint === 'string' ? { [tint]: 'color' } : (tint ?? {});
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const glowAttribute = glow ? new THREE.InstancedBufferAttribute(new Float32Array(items.length), 1) : null;
  const placements = items.map((item) => {
    dummy.position.set(...item.position);
    dummy.rotation.set(0, item.rotation ?? 0, 0);
    if (Array.isArray(item.scale)) dummy.scale.set(...item.scale);
    else dummy.scale.setScalar(item.scale ?? 1);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });
  const parts = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    let { material, geometry } = node;
    const field = tints[material.name];
    if (field) {
      material = material.clone();
      material.color.set(0xffffff);
    }
    if (glow && material.name === 'fenster') {
      material = glowMaterial(material);
      geometry = geometry.clone();
      geometry.setAttribute('aGlow', glowAttribute);
    }
    textureLibrary.register(material);
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const matrix = new THREE.Matrix4();
    items.forEach((item, i) => {
      mesh.setMatrixAt(i, matrix.multiplyMatrices(placements[i], node.matrixWorld));
      if (field) mesh.setColorAt(i, color.set(item[field] ?? item.color ?? 0xffffff));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
    parts.push({ mesh, local: node.matrixWorld.clone() });
  });
  const matrix = new THREE.Matrix4();
  return {
    glow: glowAttribute,
    /** blendet eine Instanz ein oder aus (ausgeblendet: auf null verkleinert) */
    show(i, visible) {
      for (const { mesh, local } of parts) {
        mesh.setMatrixAt(i, visible ? matrix.multiplyMatrices(placements[i], local) : HIDDEN);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/**
 * Tischlerei mit allen Ausbauteilen. Jedes Teil steht als eigene Gruppe am
 * Ursprung der Werkstatt (Halle, Häuser, Gerüste) oder an seinem Platz
 * (Ausstattung, siehe sim/workshop.ts); set() blendet ein und aus.
 */
function createWorkshop(scene, models, workshop, ground, homes) {
  const cos = Math.cos(workshop.rotation);
  const sin = Math.sin(workshop.rotation);
  const place = (x, z) => [workshop.x + x * cos + z * sin, ground, workshop.z - x * sin + z * cos];
  const part = (name, x = 0, z = 0, rotation = 0, lit = false) => {
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);
    const { glow } = instantiate(group, models[name], [{ position: place(x, z), rotation: workshop.rotation + rotation, color: workshop.color }], {
      tint: 'putz', glow: lit,
    });
    if (lit) homes.push({ glow, index: 0, level: 0, lightsOn: workshop.lightsOn, bedtime: workshop.bedtime });
    return group;
  };
  const houses = [part('tischlerei', 0, 0, 0, true), null, part('tischlerei_meister', 0, 0, 0, true)];
  const hall = part('werkhalle');
  const scaffolds = { 2: part('geruest_halle'), 3: part('geruest_haus') };
  const fittings = Object.fromEntries(FITTINGS.map((f) => [f.id, part(f.id, f.spot[0], f.spot[1], f.spot[2])]));
  // Baustoff steht am Weltursprung und wird mit seiner Gruppe an den Bauplatz geschoben
  const material = new THREE.Group();
  material.visible = false;
  scene.add(material);
  instantiate(material, models.baustoff, [{ position: [0, ground, 0] }]);
  const [cx, cy, cz] = MASTER_CHIMNEY;
  const masterChimney = [workshop.x + cx * cos + cz * sin, ground + cy, workshop.z - cx * sin + cz * cos];

  let key = '';
  return {
    /** Liefert die neue Schornsteinposition, wenn das Haus gewechselt hat, sonst null. */
    set(state) {
      const build = state.build;
      const next = `${state.level}|${state.fittings.join(',')}|${build ? `${build.kind}:${build.target}` : ''}`;
      if (next === key) return null;
      const levelChanged = key.split('|')[0] !== String(state.level);
      key = next;
      houses[0].visible = state.level < 3;
      houses[2].visible = state.level >= 3;
      hall.visible = state.level >= 2;
      for (const [level, group] of Object.entries(scaffolds)) group.visible = build?.kind === 'stufe' && build.target === Number(level);
      for (const fitting of FITTINGS) fittings[fitting.id].visible = state.fittings.includes(fitting.id);
      material.visible = build?.kind === 'ausstattung';
      if (material.visible) {
        // Baustoff neben den künftigen Platz, zur Seite des Wegknotens hin versetzt
        const [x, z, rotation] = FITTINGS.find((f) => f.id === build.target).spot;
        const [wx, , wz] = place(x + Math.sin(rotation) * 0.4, z + Math.cos(rotation) * 0.4);
        material.position.set(wx, 0, wz);
        material.rotation.y = workshop.rotation + rotation;
      }
      if (!levelChanged) return null;
      return state.level >= 3 ? masterChimney : workshop.chimney;
    },
  };
}

/** Unverformte Quader als Instanzen: [x, y, z, rotation, sx, sy, sz, Farbe]. */
function boxes(scene, list, material) {
  if (list.length === 0) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  list.forEach(([x, y, z, rotation, sx, sy, sz, hex], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (hex !== undefined) mesh.setColorAt(i, color.set(hex));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

function createStreets(scene, streets) {
  const positions = [];
  const colors = [];
  const uvs = []; // in Metern: u quer über die Gasse, v entlang (Fahrspuren der Textur laufen entlang v)
  const index = [];
  const dirt = new THREE.Color(0x8c7757);
  const color = new THREE.Color();
  streets.forEach((street, s) => {
    const base = positions.length / 3;
    const { path, width } = street;
    let along = 0;
    path.forEach(([x, z], i) => {
      if (i > 0) along += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
      const [ax, az] = path[Math.max(0, i - 1)];
      const [bx, bz] = path[Math.min(path.length - 1, i + 1)];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len;
      const nz = (bx - ax) / len;
      for (const side of [-1, 1]) {
        const px = x + nx * side * (width / 2);
        const pz = z + nz * side * (width / 2);
        positions.push(px, heightAt(px, pz) + 0.05 + s * 0.004, pz);
        const shade = 0.88 + 0.24 * Math.abs(Math.sin(px * 0.9 + pz * 1.3) * Math.cos(px * 0.37 - pz * 0.53));
        color.copy(dirt).multiplyScalar(shade);
        colors.push(color.r, color.g, color.b);
        uvs.push((side + 1) * width / 2, along);
      }
      if (i > 0) {
        const a = base + (i - 1) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    name: 'lehm', vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  textureLibrary.register(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function createSmoke(chimneys) {
  const count = chimneys.length * SMOKE_PER_CHIMNEY;
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  let p = 0;
  for (const [x, y, z] of chimneys) {
    for (let i = 0; i < SMOKE_PER_CHIMNEY; i++) {
      position.set([x, y, z], p);
      seed.set([(i + Math.random()) / SMOKE_PER_CHIMNEY, Math.random(), Math.random()], p);
      p += 3;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 600 },
      uActivity: { value: 1 },
      uLight: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uScale;
      uniform float uActivity;
      varying float vAlpha;
      void main() {
        float life = 8.0 + aSeed.y * 4.0;
        float age = fract(uTime / life + aSeed.x);
        float t = age * life;
        vec3 p = position;
        p.y += t * (0.8 + aSeed.y * 0.4);
        p.x += t * t * 0.07 + sin(t * 1.3 + aSeed.z * 20.0) * 0.5 * age;
        p.z += cos(t * 1.1 + aSeed.z * 31.0) * 0.5 * age + t * 0.2 * (aSeed.z - 0.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScale * (0.8 + age * 3.0) / max(-mv.z, 0.5);
        vAlpha = smoothstep(0.0, 0.1, age) * (1.0 - age) * 0.3 * uActivity;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float alpha = smoothstep(1.0, 0.15, dot(c, c) * 4.0) * vAlpha;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uLight * 0.3, alpha);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

/** Vogelschwärme, die über Stadt und Fluss kreisen. Bewegung komplett im Shader. */
function createBirds(flocks) {
  const position = [];
  const wing = [];
  const bird = [];
  const center = [];
  for (const { x, z, radius, height, count } of flocks) {
    for (let i = 0; i < count; i++) {
      const data = [Math.random() * 6.28, radius * (0.6 + Math.random() * 0.8), height + Math.random() * 14, (0.12 + Math.random() * 0.08) * (i % 2 ? 1 : -1)];
      const offset = [x + (Math.random() - 0.5) * 30, z + (Math.random() - 0.5) * 30];
      // zwei Dreiecke: Rumpfmitte vorn und hinten, dazu je eine Flügelspitze
      for (const [vx, vz, tip] of [[0, 0.3, 0], [0, -0.3, 0], [0.85, -0.1, 1], [0, 0.3, 0], [-0.85, -0.1, 1], [0, -0.3, 0]]) {
        position.push(vx, 0, vz);
        wing.push(tip);
        bird.push(...data);
        center.push(...offset);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  geometry.setAttribute('aBird', new THREE.Float32BufferAttribute(bird, 4));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 2));
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: /* glsl */ `
      attribute float aWing;
      attribute vec4 aBird;
      attribute vec2 aCenter;
      uniform float uTime;
      void main() {
        float a = uTime * aBird.w + aBird.x;
        vec2 heading = vec2(-sin(a), cos(a)) * sign(aBird.w);
        vec3 origin = vec3(aCenter.x + cos(a) * aBird.y, aBird.z + sin(a * 0.7 + aBird.x) * 2.5, aCenter.y + sin(a) * aBird.y);
        vec3 local = position;
        local.y += aWing * sin(uTime * 9.0 + aBird.x * 7.0) * 0.5;
        vec3 world = origin + vec3(heading.y, 0.0, -heading.x) * local.x + vec3(0.0, local.y, 0.0)
                   + vec3(heading.x, 0.0, heading.y) * local.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight;
      void main() { gl_FragColor = vec4(uLight * 0.04, 1.0); }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

// Eckturm des Rathauses in Modellkoordinaten (assets/buildings/rathaus.py: TX, TY,
// TS/2, UHR_Z); die Zifferblätter zeigen nach SO, NO, NW und SW.
const TOWER = { x: 4.95, y: -8.55, half: 2.1, clock: 20.6 };

/** Zeiger der vier Turmuhren; jede Gruppe blickt mit +z aus der Wand. */
function createTowerClocks(scene, ground) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.5, metalness: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: 0x9c3a22, roughness: 0.45, metalness: 0.5 });
  const hand = (length, width, material = metal, tail = 0.12) => {
    const geometry = new THREE.BoxGeometry(width, length, 0.03);
    geometry.translate(0, length / 2 - tail, 0);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    return mesh;
  };
  const clocks = [];
  for (let f = 0; f < 4; f++) {
    const angle = Math.PI / 4 + (f * Math.PI) / 2 - Math.PI / 2;
    // Blender (x, y) wird in three.js zu (x, -y)
    const nx = Math.cos(angle);
    const nz = -Math.sin(angle);
    const out = TOWER.half + 0.13;
    const group = new THREE.Group();
    group.position.set(RATHAUS.x + TOWER.x + nx * out, ground + TOWER.clock, RATHAUS.z - TOWER.y + nz * out);
    group.lookAt(group.position.x + nx, group.position.y, group.position.z + nz);
    const hour = hand(0.62, 0.1);
    const minute = hand(0.92, 0.065);
    minute.position.z = 0.03;
    // Sekundenzeiger nur, wenn die Uhr deine echte Uhrzeit zeigt
    const second = hand(1.02, 0.045, red, 0.25);
    second.position.z = 0.06;
    second.visible = false;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10).rotateX(Math.PI / 2), metal);
    hub.position.z = 0.05;
    group.add(hour, minute, second, hub);
    scene.add(group);
    clocks.push({ hour, minute, second });
  }
  return clocks;
}

/**
 * Prüftextur für die UVs der Modelle (?uvtest): ein Feld je Meter, geviertelt,
 * mit Achtelmeter-Raster; der Pfeil zeigt nach +v, die rote Kante liegt bei u = 0,
 * die grüne bei v = 0. channel 1 zeigt statt der Kachel-UVs den Kanal für die
 * eingebackene Verdeckung (0..1 über das ganze Modell).
 */
function uvTestTexture(channel) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      c.fillStyle = (i + j) % 2 ? '#d9d4c8' : '#8d8a84';
      c.fillRect(i * size / 2, j * size / 2, size / 2, size / 2);
    }
  }
  c.strokeStyle = 'rgba(40,40,40,.45)';
  c.lineWidth = 2;
  for (let k = 1; k < 8; k++) {
    c.beginPath();
    c.moveTo(k * size / 8, 0); c.lineTo(k * size / 8, size);
    c.moveTo(0, k * size / 8); c.lineTo(size, k * size / 8);
    c.stroke();
  }
  c.fillStyle = '#c0392b';
  c.fillRect(0, 0, 10, size); // u = 0
  c.fillStyle = '#2e8b57';
  c.fillRect(0, size - 10, size, 10); // v = 0 (unten)
  c.fillStyle = '#1d3557';
  c.beginPath();
  c.moveTo(size / 2, 60); c.lineTo(size / 2 + 70, 190); c.lineTo(size / 2 + 22, 190);
  c.lineTo(size / 2 + 22, 440); c.lineTo(size / 2 - 22, 440); c.lineTo(size / 2 - 22, 190); c.lineTo(size / 2 - 70, 190);
  c.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.flipY = false; // wie Texturen aus glTF
  texture.anisotropy = 16;
  texture.channel = channel;
  if (channel === 1) texture.repeat.set(16, 16); // sonst wäre ein Feld so groß wie das ganze Modell
  return texture;
}

/** uvTest: null, 'kachel' (UV-Kanal 0) oder 'verdeckung' (UV-Kanal 1) */
export async function createTown(scene, { uvTest = null } = {}) {
  const loader = new GLTFLoader();
  const loaded = await Promise.all(MODELS.map((name) => loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`)));
  if (uvTest) {
    const texture = uvTestTexture(uvTest === 'verdeckung' ? 1 : 0);
    for (const gltf of loaded) {
      gltf.scene.traverse((node) => {
        if (!node.isMesh || !node.geometry.attributes[texture.channel ? 'uv1' : 'uv']) return;
        node.material.map = texture;
        node.material.color.set(0xffffff);
      });
    }
  }
  const models = Object.fromEntries(MODELS.map((name, i) => [name.split('/')[1], loaded[i]]));
  const layout = createLayout();
  const ground = TOWN_HEIGHT - 0.05;

  // Markt, Straßen
  const marketGeometry = new THREE.BoxGeometry(MARKET.w + 1, 0.3, MARKET.d + 1);
  const marketUv = marketGeometry.attributes.uv; // in Metern, damit das Pflaster im Maß der übrigen Texturen liegt
  for (let i = 0; i < marketUv.count; i++) marketUv.setXY(i, marketUv.getX(i) * (MARKET.w + 1), marketUv.getY(i) * (MARKET.d + 1));
  const marketMaterial = new THREE.MeshStandardMaterial({ name: 'pflaster', color: 0x8f887a, roughness: 0.9 });
  textureLibrary.register(marketMaterial);
  const market = new THREE.Mesh(marketGeometry, marketMaterial);
  market.position.set(MARKET.x, TOWN_HEIGHT - 0.08, MARKET.z);
  market.receiveShadow = true;
  scene.add(market);
  createStreets(scene, layout.streets);

  // Häuser je Modell als Instanzen, mit Farben je Haus; Fensterlicht je Haus.
  // Die Häuser der Bauplätze stehen mit in den Instanzen und bleiben verborgen,
  // bis sie gebaut werden (setGrowth).
  const homes = [];
  const buildings = [...layout.houses, ...layout.plots];
  const plotHouses = new Array(layout.plots.length);
  for (const model of new Set(buildings.map((h) => h.model))) {
    const group = buildings.filter((h) => h.model === model);
    const handle = instantiate(
      scene,
      models[model],
      group.map((h) => ({ ...h, position: [h.x, ground, h.z] })),
      { tint: HOUSE_TINTS, glow: true },
    );
    group.forEach((h, i) => {
      const home = { glow: handle.glow, index: i, level: 0, lightsOn: h.lightsOn, bedtime: h.bedtime, active: true };
      homes.push(home);
      const plot = layout.plots.indexOf(h);
      if (plot >= 0) {
        home.active = false;
        handle.show(i, false);
        plotHouses[plot] = { show: (visible) => handle.show(i, visible), home };
      }
    });
  }
  // Gerüst, Fundament und Baustoff je Bauplatz, auf die Maße des künftigen Hauses gestreckt
  const scaffolds = instantiate(
    scene, models.baugeruest,
    layout.plots.map((p) => ({
      position: [p.x, ground, p.z], rotation: p.rotation,
      scale: [p.footprint.hw * 2 / 8, SCAFFOLD_HEIGHT[p.variant] ?? 1, p.footprint.hd * 2 / 9.4],
    })),
  );
  layout.plots.forEach((_, i) => scaffolds.show(i, false));
  const { glow: rathausGlow } = instantiate(
    scene, models.rathaus, [{ position: [RATHAUS.x, ground, RATHAUS.z], rotation: RATHAUS.rotation }], { glow: true },
  );
  homes.push({ glow: rathausGlow, index: 0, level: 0, lightsOn: 0.1, bedtime: 23.5, active: true });
  const clocks = createTowerClocks(scene, ground);
  let realClock = false;
  const workshop = createWorkshop(scene, models, layout.workshops[0], ground, homes);

  // Markt: Brunnen und Stände
  instantiate(scene, models.brunnen, [{ position: [WELL.x, TOWN_HEIGHT + 0.07, WELL.z], rotation: 0.4 }]);
  instantiate(
    scene, models.marktstand,
    layout.stalls.map((s) => ({ position: [s.x, TOWN_HEIGHT + 0.07, s.z], rotation: s.rotation, color: s.color })),
    { tint: 'tuch' },
  );

  // Gärten: Zäune und Beete
  const fence = [];
  const soil = [];
  const crops = [];
  const CROP_COLORS = [0x5f8a3a, 0x86a04a, 0x7f9f9a];
  for (const g of layout.gardens) {
    const cos = Math.cos(g.rotation);
    const sin = Math.sin(g.rotation);
    const place = (lx, lz) => [g.x + lx * cos + lz * sin, g.z - lx * sin + lz * cos];
    // Drei Seiten: links, rechts, hinten (im Modell liegt "hinten" bei -z)
    const sides = [
      [[-g.w / 2, g.d / 2], [-g.w / 2, -g.d / 2]],
      [[g.w / 2, g.d / 2], [g.w / 2, -g.d / 2]],
      [[-g.w / 2, -g.d / 2], [g.w / 2, -g.d / 2]],
    ];
    for (const [[ax, az], [bx, bz]] of sides) {
      const length = Math.hypot(bx - ax, bz - az);
      const posts = Math.max(2, Math.round(length / 2.2));
      for (let i = 0; i <= posts; i++) {
        const [x, z] = place(ax + ((bx - ax) * i) / posts, az + ((bz - az) * i) / posts);
        fence.push([x, TOWN_HEIGHT + 0.55, z, g.rotation, 0.12, 1.1, 0.12]);
      }
      const [mx, mz] = place((ax + bx) / 2, (az + bz) / 2);
      const along = ax === bx ? g.rotation + Math.PI / 2 : g.rotation;
      for (const h of [0.45, 0.9]) fence.push([mx, TOWN_HEIGHT + h, mz, along, length, 0.07, 0.05]);
    }
  }
  for (const bed of layout.beds) {
    soil.push([bed.x, TOWN_HEIGHT + 0.06, bed.z, bed.rotation, bed.w, 0.16, bed.d, 0x4a3a28]);
    crops.push([bed.x, TOWN_HEIGHT + 0.22, bed.z, bed.rotation, bed.w * 0.6, 0.26, bed.d * 0.92, CROP_COLORS[bed.crop]]);
  }
  boxes(scene, fence, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }));
  boxes(scene, [...soil, ...crops], new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));

  // Bewuchs
  const plants = (list) => list.map(([x, y, z, rotation, scale]) => ({ position: [x, y, z], rotation, scale }));
  instantiate(scene, models.laubbaum, plants([...layout.trees.oaks, ...layout.trees.fruitTrees]));
  instantiate(scene, models.kiefer, plants(layout.trees.pines));
  instantiate(scene, models.busch, plants(layout.trees.bushes));

  // Steg und Kähne
  instantiate(scene, models.steg, [{ position: [layout.jetty.x, WATER_LEVEL, layout.jetty.z] }]);
  const boats = layout.boats.map((boat, i) => {
    const model = models.kahn.scene.clone();
    model.traverse((node) => { if (node.isMesh) node.castShadow = node.receiveShadow = true; });
    model.position.set(boat.x, WATER_LEVEL, boat.z);
    model.rotation.y = boat.rotation;
    scene.add(model);
    return { model, heading: boat.rotation, phase: i * 2.1 };
  });

  // Licht an Markt und Gassen
  const lanterns = layout.lanterns.map(({ x, z }) => {
    const light = new THREE.PointLight(0xffa24a, 0, 24, 1.8);
    light.position.set(x, TOWN_HEIGHT + 2.6, z);
    scene.add(light);
    return light;
  });

  // Schornsteine: Häuser, Bauplätze, zuletzt die Werkstatt (moveWorkshopSmoke greift auf die letzten zu)
  const houseChimneys = layout.houses.map((b) => b.chimney).filter(Boolean);
  const plotChimneys = layout.plots.map((p) => p.chimney);
  const smoke = createSmoke([...houseChimneys, ...plotChimneys.filter(Boolean), ...layout.workshops.map((b) => b.chimney)]);
  scene.add(smoke);
  /** erstes Rauchteilchen je Bauplatz (oder -1 ohne Schornstein) */
  const plotSmoke = [];
  let next = houseChimneys.length * SMOKE_PER_CHIMNEY;
  for (const chimney of plotChimneys) {
    plotSmoke.push(chimney ? next : -1);
    if (chimney) next += SMOKE_PER_CHIMNEY;
  }
  /** Rauch eines Bauplatzes an (am Schornstein) oder aus (tief unter der Erde) */
  const setPlotSmoke = (plot, on) => {
    const first = plotSmoke[plot];
    if (first < 0) return;
    const [x, y, z] = plotChimneys[plot];
    const position = smoke.geometry.attributes.position;
    for (let i = first; i < first + SMOKE_PER_CHIMNEY; i++) position.setXYZ(i, x, on ? y : -500, z);
    position.needsUpdate = true;
  };
  layout.plots.forEach((_, i) => setPlotSmoke(i, false));
  let growthKey = '';
  /** Rauch der Werkstatt (die letzten Teilchen) an einen anderen Schornstein setzen */
  const moveWorkshopSmoke = ([x, y, z]) => {
    const position = smoke.geometry.attributes.position;
    for (let i = position.count - SMOKE_PER_CHIMNEY; i < position.count; i++) position.setXYZ(i, x, y, z);
    position.needsUpdate = true;
  };
  const birds = createBirds([
    { x: 0, z: 10, radius: 45, height: 30, count: 9 },
    { x: 30, z: -62, radius: 30, height: 14, count: 6 },
    { x: -90, z: 60, radius: 55, height: 38, count: 7 },
  ]);
  scene.add(birds);

  const bell = (h, center, width) => Math.exp(-(((h - center) / width) ** 2));
  let lanternLevel = 0;

  return {
    layout,
    /**
     * Zeigt die Tischlerei im Ausbaustand der Simulation (GameState.workshop):
     * Haus der Stufe, Werkhalle, Gerüste, eingebaute Ausstattung, Baustoff an der künftigen.
     */
    setWorkshop(state) {
      const moved = workshop.set(state);
      if (moved) moveWorkshopSmoke(moved);
    },
    /**
     * Zeigt das Wachstum der Stadt (GameState.growth): fertige Häuser mit Licht und
     * Rauch, Baustellen mit Gerüst – das Haus steht darin, sobald es gerichtet wird.
     */
    setGrowth(growth) {
      const stage = (i) => {
        if (growth.built.includes(i)) return 'fertig';
        const site = growth.sites.find((x) => x.plot === i);
        if (!site) return 'leer';
        return site.progress / site.need >= RAISED ? 'gerichtet' : 'fundament';
      };
      const stages = layout.plots.map((_, i) => stage(i));
      const key = stages.join(',');
      if (key === growthKey) return;
      const before = growthKey.split(',');
      growthKey = key;
      stages.forEach((now, i) => {
        if (before[i] === now) return;
        const house = plotHouses[i];
        house.show(now === 'fertig' || now === 'gerichtet');
        house.home.active = now === 'fertig';
        scaffolds.show(i, now === 'fundament' || now === 'gerichtet');
        setPlotSmoke(i, now === 'fertig');
      });
    },
    /** Turmuhr: true zeigt die Uhrzeit des Rechners (mit Sekundenzeiger), false die Spielzeit. */
    setRealClock(on) {
      realClock = on;
      for (const clock of clocks) clock.second.visible = on;
    },
    /** Für die Größe der Rauchpartikel: Höhe des Zeichenpuffers und Blickwinkel der Kamera. */
    setViewport(height, fovDegrees) {
      smoke.material.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2));
    },
    /** @param env Tag-Nacht-Zustand, @param dt Sekunden */
    update(env, dt) {
      const { night, hours, elapsed, light } = env;
      const lateHours = hours < 12 ? hours + 24 : hours;
      const changed = new Set();
      for (const home of homes) {
        const awake = home.active && night > home.lightsOn && lateHours < home.bedtime;
        const next = home.level + ((awake ? 1 : 0) - home.level) * Math.min(1, dt * 1.5);
        if (Math.abs(next - home.level) < 1e-4) continue;
        home.level = next;
        home.glow.array[home.index] = next;
        changed.add(home.glow);
      }
      for (const attribute of changed) attribute.needsUpdate = true;

      // Turmuhr: Stundenzeiger zweimal am Tag rundum, Minutenzeiger jede Stunde.
      // Mit echter Uhrzeit springt der Sekundenzeiger im Sekundentakt.
      let clockHours = hours;
      let seconds = 0;
      if (realClock) {
        const now = new Date();
        seconds = now.getSeconds();
        clockHours = now.getHours() + now.getMinutes() / 60 + seconds / 3600;
      }
      const hourAngle = ((clockHours % 12) / 12) * Math.PI * 2;
      const minuteAngle = (clockHours % 1) * Math.PI * 2;
      for (const clock of clocks) {
        clock.hour.rotation.z = -hourAngle;
        clock.minute.rotation.z = -minuteAngle;
        clock.second.rotation.z = -(seconds / 60) * Math.PI * 2;
      }

      lanternLevel += ((night > 0.35 ? 1 : 0) - lanternLevel) * Math.min(1, dt);
      for (const lantern of lanterns) lantern.intensity = lanternLevel * 26;

      smoke.material.uniforms.uTime.value = elapsed;
      smoke.material.uniforms.uLight.value.copy(light);
      // morgens, mittags und abends wird gekocht
      smoke.material.uniforms.uActivity.value = 0.25 + 0.75 * Math.max(bell(hours, 7, 1.5), bell(hours, 12, 1.2), bell(hours, 18.5, 2.2));

      birds.visible = night < 0.5;
      birds.material.uniforms.uTime.value = elapsed;
      birds.material.uniforms.uLight.value.copy(light);

      for (const boat of boats) {
        boat.model.position.y = WATER_LEVEL + Math.sin(elapsed * 0.9 + boat.phase) * 0.035;
        boat.model.rotation.set(Math.sin(elapsed * 0.7 + boat.phase) * 0.02, boat.heading, Math.sin(elapsed * 1.1 + boat.phase) * 0.035);
      }
    },
  };
}
