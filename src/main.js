// Einstieg: Szene, Hauptschleife und die Verbindung von Simulation (src/sim),
// Darstellung (src/world) und Oberfläche (src/ui).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Game, TICKS_PER_DAY, TICKS_PER_HOUR } from './sim/game.ts';
import { Interface } from './ui/ui.ts';
import { createAgents } from './world/agents.js';
import { DayNight } from './world/sky.js';
import { createTerrain, TOWN_HEIGHT } from './world/terrain.js';
import { createTown } from './world/town.js';
import { River } from './world/water.js';

// Adresszeile: ?zeit=19.5 (neues Spiel, vorgespult bis zu dieser Uhrzeit, ohne Spielstand)
//              ?tempo=0|1|3|10 (Geschwindigkeit, 0 = Pause) · ?neu (Spielstand verwerfen)
//              ?blick=markt|tischlerei|fluss|nordufer|stadt · ?q=niedrig (halbe Schattenkarte, Pixelverhältnis 1)
const params = new URLSearchParams(location.search);
const lowQuality = params.get('q') === 'niedrig';
const pixelRatio = lowQuality ? 1 : Math.min(window.devicePixelRatio, 2);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // pro Bild genau einmal, trotz mehrerer Durchgänge
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 6000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 6;
controls.maxDistance = 420;
controls.enableDamping = true;

const VIEWS = {
  start: [[84, 50, 56], [34, 0, 0]],
  stadt: [[-70, 45, 95], [-10, 0, 5]],
  markt: [[13, 5.5, 23], [-10, 6.5, 0]],
  tischlerei: [[63, 8, 19], [50, 3.5, -4]],
  fluss: [[38, 4.2, -50], [-80, 0, -73]],
  nordufer: [[6, 3.4, -85], [-2, 7, -30]],
};
const [eye, target] = VIEWS[params.get('blick')] ?? VIEWS.start;
const vector = (name, fallback) => params.get(name)?.split(',').map(Number) ?? fallback; // ?auge=x,y,z&ziel=x,y,z
camera.position.set(...vector('auge', eye));
controls.target.set(...vector('ziel', target));

const dayNight = new DayNight(scene, renderer, lowQuality ? 2048 : 4096);
dayNight.setTime(Number(params.get('zeit') ?? 6));
scene.add(createTerrain());
const river = new River();
scene.add(river.mesh);

const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lowQuality ? 0 : 4 }),
);
composer.addPass(new RenderPass(scene, camera));
// Wächter: Ein einzelner Bildpunkt ohne gültigen Wert (NaN, unendlich) würde vom
// Bloom zu großen dunklen Rechtecken verschmiert. Solche Punkte werden schwarz.
composer.addPass(new ShaderPass({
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
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.6, 1.3);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let town = null;

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);
  const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
  river.setSize(buffer.x, buffer.y);
  town?.setViewport(buffer.y, camera.fov);
}
window.addEventListener('resize', resize);
resize();

// Spiel: Bei einfacher Geschwindigkeit dauert eine Spielstunde 30 Sekunden.
const SAVE_KEY = 'coepenick.spielstand.1';
const TICKS_PER_SECOND = TICKS_PER_HOUR / 30;
const MAX_TICKS_PER_FRAME = 90;
const persistent = !params.has('zeit');
let speed = Number(params.get('tempo') ?? 1);
let pending = 0; // angefangener Zeitschritt
let game = null;
let agents = null;
let ui = null;
let savedHour = -1;

function save() {
  if (!persistent || !game) return;
  try {
    localStorage.setItem(SAVE_KEY, game.serialize());
  } catch {
    // voller oder gesperrter Speicher: Das Spiel läuft ohne Spielstand weiter
  }
}

function startGame(fresh) {
  const stored = fresh || !persistent ? null : localStorage.getItem(SAVE_KEY);
  game = (stored && Game.load(town.layout, stored)) || Game.create(town.layout);
  if (params.has('zeit')) {
    const target = Math.round(Number(params.get('zeit')) * TICKS_PER_HOUR) % TICKS_PER_DAY;
    for (let i = 0; i < TICKS_PER_DAY && game.state.tick % TICKS_PER_DAY !== target; i++) game.tick();
  }
  pending = 0;
  savedHour = Math.floor(game.state.tick / TICKS_PER_HOUR);
}

// Kameraflug zu einem Gebäude
const FOCUS = { tischlerei: [[67, 15, 25], [49, 2.5, -1]], markt: [[36, 25, 42], [9, 1.6, 2]] };
let flight = null;
function focus(place) {
  const [to, at] = FOCUS[place];
  flight = {
    t: 0, fromEye: camera.position.clone(), fromTarget: controls.target.clone(),
    eye: new THREE.Vector3(...to), target: new THREE.Vector3(...at),
  };
}

// Klick auf Werkstatt oder Markt öffnet das Fenster; das Rathaus verdeckt nur
const pickBoxes = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const hit = new THREE.Vector3();
function pick(event) {
  pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  let best = null;
  let bestDistance = Infinity;
  for (const entry of pickBoxes) {
    if (!raycaster.ray.intersectBox(entry.box, hit)) continue;
    const distance = hit.distanceToSquared(raycaster.ray.origin);
    if (distance < bestDistance) {
      best = entry.place;
      bestDistance = distance;
    }
  }
  return best;
}
let pressed = null;
renderer.domElement.addEventListener('pointerdown', (event) => {
  flight = null;
  pressed = event.button === 0 ? [event.clientX, event.clientY] : null;
});
renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pressed || !ui || Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > 5) return;
  const place = pick(event);
  if (place) ui.open(place);
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (event.buttons === 0) renderer.domElement.style.cursor = pick(event) ? 'pointer' : '';
});

// Schilder über den Gebäuden
const signs = [];
const projected = new THREE.Vector3();
function placeSigns() {
  for (const sign of signs) {
    projected.copy(sign.position).project(camera);
    const visible = projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
    ui.anchor(sign.place, (projected.x * 0.5 + 0.5) * window.innerWidth, (-projected.y * 0.5 + 0.5) * window.innerHeight, visible);
  }
}

Promise.all([createTown(scene), createAgents(scene)]).then(([createdTown, createdAgents]) => {
  town = createdTown;
  agents = createdAgents;
  resize();

  const { layout } = town;
  const block = (place, x, z, w, d, y0, y1) => pickBoxes.push({
    place, box: new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y1, z + d / 2)),
  });
  const workshop = layout.workshops[0];
  block('tischlerei', workshop.x, workshop.z, workshop.w, workshop.d, TOWN_HEIGHT, TOWN_HEIGHT + 9);
  block('markt', layout.market.x, layout.market.z, layout.market.w, layout.market.d, TOWN_HEIGHT - 0.3, TOWN_HEIGHT + 0.1);
  for (const stall of layout.stalls) block('markt', stall.x, stall.z, 4, 3, TOWN_HEIGHT, TOWN_HEIGHT + 2.8);
  block(null, layout.rathaus.x, layout.rathaus.z, layout.rathaus.w, layout.rathaus.d, TOWN_HEIGHT, TOWN_HEIGHT + 14);
  signs.push(
    { place: 'tischlerei', position: new THREE.Vector3(workshop.x - 2, TOWN_HEIGHT + 10.5, workshop.z) },
    { place: 'markt', position: new THREE.Vector3(layout.stalls[1].x + 2.5, TOWN_HEIGHT + 4.2, layout.market.z - 7) },
  );

  startGame(params.has('neu'));
  ui = new Interface({
    game: () => game,
    speed: () => speed,
    setSpeed: (value) => { speed = value; },
    newGame: () => { startGame(true); save(); },
    save,
    focus,
  });
  window.addEventListener('pagehide', save);
  document.body.dataset.ready = 'true';
});

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);

  if (flight) {
    flight.t = Math.min(1, flight.t + dt / 1.3);
    const k = flight.t * flight.t * (3 - 2 * flight.t);
    camera.position.lerpVectors(flight.fromEye, flight.eye, k);
    controls.target.lerpVectors(flight.fromTarget, flight.target, k);
    if (flight.t >= 1) flight = null;
  }
  controls.update();
  controls.target.y = Math.max(controls.target.y, -1);
  camera.position.y = Math.max(camera.position.y, 0.6);

  if (game) {
    // Feste Zeitschritte; der Rest wandert als Anteil in die Darstellung
    pending += dt * speed * TICKS_PER_SECOND;
    const steps = Math.min(Math.floor(pending), MAX_TICKS_PER_FRAME);
    pending -= Math.floor(pending);
    for (let i = 0; i < steps; i++) game.tick();
    dayNight.setTime(game.hours + pending / TICKS_PER_HOUR);
    agents.update(game, pending, dt, speed);
    const hour = Math.floor(game.state.tick / TICKS_PER_HOUR);
    if (hour !== savedHour) {
      savedHour = hour;
      save();
    }
    ui.update();
    placeSigns();
  }

  dayNight.update(dt, 0, controls.target, camera);
  town?.update(dayNight, dt);
  river.update(dayNight.elapsed, dayNight);
  bloom.threshold = dayNight.bloomThreshold;

  renderer.shadowMap.needsUpdate = true;
  river.renderPasses(renderer, scene, camera, dayNight);
  composer.render();
});

// Für Tests und zum Ausprobieren in der Konsole
window.coepenick = {
  scene, camera, controls, dayNight, river, TOWN_HEIGHT,
  get game() { return game; },
  get ui() { return ui; },
  setSpeed(value) { speed = value; },
};
