// Einstieg: Szene, Hauptschleife und die Verbindung von Simulation (src/sim),
// Darstellung (src/world) und Oberfläche (src/ui).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Game, TICKS_PER_DAY, TICKS_PER_HOUR } from './sim/game.ts';
import { change, isGraphics, loadSettings, PAN_FACTOR, PRESETS, saveSettings } from './settings.ts';
import { Messfahrt } from './messen.js';
import { Interface } from './ui/ui.ts';
import { createAgents } from './world/agents.js';
import { Graphics } from './world/graphics.js';
import { createRouteOverlay } from './world/routes.js';
import { DayNight } from './world/sky.js';
import { createTerrain, TOWN_HEIGHT } from './world/terrain.js';
import { textureLibrary } from './world/materials.js';
import { createTown } from './world/town.js';
import { River } from './world/water.js';

// Maus: Kamera drehen (links), schieben (rechts), zoomen (Rad) · WASD oder Pfeiltasten: Karte bewegen (Umschalt: schnell)
// Adresszeile: ?zeit=19.5 (neues Spiel, vorgespult bis zu dieser Uhrzeit, ohne Spielstand)
//              ?tempo=0|1|3|10 (Geschwindigkeit, 0 = Pause) · ?neu (Spielstand verwerfen)
//              ?blick=markt|tischlerei|fluss|neuegasse|nordufer|stadt · ?q=niedrig|mittel|hoch|ultra (Grafikstufe)
//              ?tage=14 (Probespiel so viele Tage vorgespult: Zuzug und Baustellen im Neubauviertel)
//              ?messen (Messfahrt: feste Kamerafahrt, Bildzeiten und Zeichenaufrufe in die Konsole)
const params = new URLSearchParams(location.search);
const measuring = params.has('messen');
// Mit ?zeit oder ?messen läuft ein Probespiel: kein Spielstand, keine gemerkten Einstellungen
const persistent = !params.has('zeit') && !measuring;
// Uhrzeit des Probespiels; die Messfahrt beginnt ohne Angabe um 12 Uhr
const startHour = params.get('zeit') ?? (measuring ? '12' : null);
function browserStore() {
  try {
    return window.localStorage;
  } catch {
    return null; // Speicher gesperrt (etwa in manchen eingebetteten Seiten)
  }
}
const store = persistent ? browserStore() : null;
// Einstellungen (Optionsfenster) liegen getrennt vom Spielstand und bleiben über Neustarts erhalten
const settings = loadSettings(store);
// ?q=niedrig|mittel|hoch|ultra: Grafikstufe für diesen Besuch (wird erst gemerkt, wenn man Einstellungen ändert)
if (params.get('q') in PRESETS) change(settings, 'grafik', params.get('q'));
// ?tex=aus|512|1024|2048 stellt nur die Texturen um (zum Vergleichen und Messen)
if (params.has('tex')) change(settings, 'texturen', params.get('tex') === 'aus' ? 'aus' : Number(params.get('tex')));

// Ladebildschirm (steht fertig in index.html): Fortschritt 0..1 und eine Zeile Text
const loader = document.getElementById('lader');
function loading(share, text) {
  if (!loader) return;
  const bar = loader.querySelector('#lader-stand');
  bar.style.width = `${Math.round(Math.max(share, parseFloat(bar.style.width) / 100 || 0) * 100)}%`;
  if (text) loader.querySelector('#lader-text').textContent = text;
}
loading(0.08, 'Das Land wird vermessen …');
// Modelle zählen: Jede geladene Datei rückt den Balken ein Stück weiter
THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
  loading(0.1 + 0.72 * (loaded / Math.max(total, 30)), 'Häuser, Stände und Gesinde werden gezimmert …');
};

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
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

// Die fünf Vergleichskameras (docs/GRAFIKPLAN.md): markt, tischlerei, fluss, neuegasse, stadt.
// Sie bleiben unverändert, damit Bilder verschiedener Stände deckungsgleich sind.
const VIEWS = {
  start: [[84, 50, 56], [34, 0, 0]],
  stadt: [[-70, 45, 95], [-10, 0, 5]],
  markt: [[13, 5.5, 23], [-10, 6.5, 0]],
  tischlerei: [[63, 8, 19], [50, 3.5, -4]],
  fluss: [[38, 4.2, -50], [-80, 0, -73]],
  neuegasse: [[-6, 11, 134], [-46, 2.5, 120]],
  nordufer: [[6, 3.4, -85], [-2, 7, -30]],
};
// Stationen der Messfahrt (?messen), in dieser Reihenfolge
const TOUR = ['stadt', 'markt', 'tischlerei', 'fluss', 'neuegasse'];
const [eye, target] = VIEWS[params.get('blick')] ?? VIEWS.start;
const vector = (name, fallback) => params.get(name)?.split(',').map(Number) ?? fallback; // ?auge=x,y,z&ziel=x,y,z
camera.position.set(...vector('auge', eye));
controls.target.set(...vector('ziel', target));

const dayNight = new DayNight(scene, renderer);
dayNight.setTime(Number(startHour ?? 6));
scene.add(createTerrain());
const river = new River();
scene.add(river.mesh);

// Bildaufbau mit allen Grafikeinstellungen (Kantenglättung, Auflösung, Schatten, Verdeckung …)
const graphics = new Graphics(renderer, scene, camera, dayNight, river);

let town = null;

// Rauchpartikel hängen an der Höhe des Zeichenpuffers (ändert sich auch mit der Auflösung)
graphics.onResize = (buffer) => town?.setViewport(buffer.y, camera.fov);
graphics.apply(settings);
textureLibrary.init(renderer);
textureLibrary.apply(settings.texturen);
function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  graphics.resize();
}
window.addEventListener('resize', resize);
resize();

// Spiel: Bei einfacher Geschwindigkeit dauert eine Spielstunde 30 Sekunden.
const SAVE_KEY = 'coepenick.spielstand.1';
const TICKS_PER_SECOND = TICKS_PER_HOUR / 30;
const MAX_TICKS_PER_FRAME = 90;
let speed = Number(params.get('tempo') ?? (settings.start === 'pause' ? 0 : 1));
let pending = 0; // angefangener Zeitschritt
let game = null;
let agents = null;
let ui = null;
let savedHour = -1;
let framesReady = 0; // gezeichnete Bilder mit fertiger Stadt, danach fällt der Ladebildschirm
const routes = createRouteOverlay(scene);

// Nachtsprung: Abblenden, die Nacht durchrechnen, am Morgen wieder aufblenden.
// Automatisch ab 23 Uhr, solange die Zeit läuft (abschaltbar in den Einstellungen).
let sleeping = false;
const veil = document.createElement('div');
veil.className = 'nachtschleier';
veil.innerHTML = '<span>Die Nacht vergeht …</span>';
document.body.append(veil);

function sleep() {
  if (sleeping || !game?.canSleep) return;
  sleeping = true;
  veil.classList.add('an');
  setTimeout(() => {
    game.skipNight();
    pending = 0;
    savedHour = Math.floor(game.state.tick / TICKS_PER_HOUR);
    save();
    setTimeout(() => {
      veil.classList.remove('an');
      sleeping = false;
    }, 350);
  }, 650);
}

function save() {
  if (!store || !game) return;
  try {
    store.setItem(SAVE_KEY, game.serialize());
  } catch {
    // voller oder gesperrter Speicher: Das Spiel läuft ohne Spielstand weiter
  }
}

function startGame(fresh) {
  let stored = null;
  try {
    stored = fresh || !store ? null : store.getItem(SAVE_KEY);
  } catch {
    stored = null;
  }
  game = (stored && Game.load(town.layout, stored)) || Game.create(town.layout);
  if (startHour !== null) {
    const days = THREE.MathUtils.clamp(Math.floor(Number(params.get('tage')) || 0), 0, 365);
    for (let i = 0; i < days * TICKS_PER_DAY; i++) game.tick();
    const target = Math.round(Number(startHour) * TICKS_PER_HOUR) % TICKS_PER_DAY;
    for (let i = 0; i < TICKS_PER_DAY && game.state.tick % TICKS_PER_DAY !== target; i++) game.tick();
  }
  pending = 0;
  savedHour = Math.floor(game.state.tick / TICKS_PER_HOUR);
}

// Kameraflug zu einem Gebäude und zurück. Beim Öffnen des ersten Fensters merkt
// sich die Kamera ihren Platz; wechselt man von Gebäude zu Gebäude, bleibt dieser
// Platz gemerkt, und beim Schließen fliegt sie dorthin zurück.
const FOCUS = {
  tischlerei: [[60, 18, 26], [45.5, 2.5, -3]],
  markt: [[36, 25, 42], [9, 1.6, 2]],
  // über den Markt auf Schaugiebel und Eckturm; das Fenster rechts verdeckt nur Häuser
  rathaus: [[66, 50, 30], [2, 17, -5]],
};
let flight = null;
let homeView = null;
function flyTo(eye, target) {
  flight = {
    t: 0, fromEye: camera.position.clone(), fromTarget: controls.target.clone(),
    eye: eye.clone(), target: target.clone(),
  };
}
function focus(place) {
  if (!settings.kameraflug || !FOCUS[place]) return;
  following = false;
  homeView ??= { eye: camera.position.clone(), target: controls.target.clone() };
  const [to, at] = FOCUS[place];
  flyTo(new THREE.Vector3(...to), new THREE.Vector3(...at));
}
function unfocus() {
  if (!homeView) return;
  flyTo(homeView.eye, homeView.target);
  homeView = null;
}

// Kamera am Karren: Das Ziel wandert mit, drehen und zoomen bleibt frei
let following = false;
let followZoom = false; // beim Anheften einmal näher heranrücken
const shift = new THREE.Vector3();
function follow(on) {
  following = on;
  followZoom = on && camera.position.distanceTo(controls.target) > 60;
  if (on) {
    flight = null;
    homeView = null; // die Kamera gehört jetzt dem Karren
  }
}
function followCart(dt) {
  if (!following || !agents) return;
  shift.copy(agents.cartPosition).setY(agents.cartPosition.y + 1.2).sub(controls.target).multiplyScalar(Math.min(1, dt * 4));
  controls.target.add(shift);
  camera.position.add(shift);
  if (!followZoom) return;
  shift.subVectors(camera.position, controls.target);
  const distance = shift.length();
  if (distance < 46) followZoom = false;
  else camera.position.copy(controls.target).addScaledVector(shift, Math.max(45, distance * (1 - Math.min(1, dt * 2.5))) / distance);
}
renderer.domElement.addEventListener('wheel', () => { followZoom = false; }, { passive: true });

// Karte mit WASD oder den Pfeiltasten verschieben; Umschalt beschleunigt
const PAN_KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const PAN_LIMIT = { x: 330, zMin: -300, zMax: 240 };
const held = new Set();
let hurry = false;
window.addEventListener('keydown', (event) => {
  hurry = event.shiftKey;
  if (!(event.code in PAN_KEYS) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') return;
  event.preventDefault();
  held.add(event.code);
});
window.addEventListener('keyup', (event) => {
  hurry = event.shiftKey;
  held.delete(event.code);
});
window.addEventListener('blur', () => held.clear());
const sideways = new THREE.Vector3();
const ahead = new THREE.Vector3();
function panByKeys(dt) {
  let right = 0;
  let forward = 0;
  for (const code of held) {
    right += PAN_KEYS[code][0];
    forward += PAN_KEYS[code][1];
  }
  if (right === 0 && forward === 0) return;
  flight = null;
  following = false;
  // Die Querachse der Kamera liegt immer waagerecht; „vorwärts" steht senkrecht dazu auf dem Boden
  sideways.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  ahead.set(sideways.z, 0, -sideways.x);
  const speed = (10 + camera.position.distanceTo(controls.target) * 0.8) * (hurry ? 2.5 : 1) * PAN_FACTOR[settings.kameratempo];
  shift.set(0, 0, 0).addScaledVector(sideways, right).addScaledVector(ahead, forward).normalize().multiplyScalar(speed * dt);
  const x = THREE.MathUtils.clamp(controls.target.x + shift.x, -PAN_LIMIT.x, PAN_LIMIT.x);
  const z = THREE.MathUtils.clamp(controls.target.z + shift.z, PAN_LIMIT.zMin, PAN_LIMIT.zMax);
  shift.set(x - controls.target.x, 0, z - controls.target.z);
  controls.target.add(shift);
  camera.position.add(shift);
}

// Klick auf Werkstatt, Markt oder Rathaus öffnet das Fenster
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
  if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) following = false; // Karte von Hand geschoben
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

// Schilder über den Gebäuden und über dem Karren, solange er einen Befehl hat
const signs = [];
const workshopSign = new THREE.Vector3(); // folgt der Höhe des Hauses je Ausbaustufe
const cartSign = new THREE.Vector3();
const projected = new THREE.Vector3();
function placeSigns() {
  cartSign.copy(agents.cartPosition).setY(agents.cartPosition.y + 2.9);
  const workshop = town.layout.workshops[0];
  workshopSign.set(workshop.x - 2, TOWN_HEIGHT + (game.state.workshop.level >= 3 ? 13.6 : 10.5), workshop.z);
  for (const sign of signs) {
    projected.copy(sign.position).project(camera);
    const visible = (sign.shown?.() ?? true) && projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
    ui.anchor(sign.key, (projected.x * 0.5 + 0.5) * window.innerWidth, (-projected.y * 0.5 + 0.5) * window.innerHeight, visible);
  }
}

// ?uvtest zeigt die Kachel-UVs der Modelle als Schachbrett, ?uvtest=verdeckung den zweiten UV-Kanal
const uvTest = params.has('uvtest') ? (params.get('uvtest') === 'verdeckung' ? 'verdeckung' : 'kachel') : null;
Promise.all([createTown(scene, { uvTest }), createAgents(scene)]).then(([createdTown, createdAgents]) => {
  loading(0.86, 'Die Gassen füllen sich …');
  town = createdTown;
  town.setRealClock(settings.turmuhr === 'echt');
  agents = createdAgents;
  resize();

  const { layout } = town;
  const block = (place, x, z, w, d, y0, y1) => pickBoxes.push({
    place, box: new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y1, z + d / 2)),
  });
  const workshop = layout.workshops[0];
  // ganzes Grundstück samt Werkhalle; die Höhe reicht für das Meisterhaus
  block('tischlerei', workshop.footprint.x, workshop.footprint.z, workshop.lot.w, workshop.lot.d, TOWN_HEIGHT, TOWN_HEIGHT + 11);
  block('markt', layout.market.x, layout.market.z, layout.market.w, layout.market.d, TOWN_HEIGHT - 0.3, TOWN_HEIGHT + 0.1);
  for (const stall of layout.stalls) block('markt', stall.x, stall.z, 4, 3, TOWN_HEIGHT, TOWN_HEIGHT + 2.8);
  // Rathaus mit Giebeln und Eckturm (Maße wie in assets/buildings/rathaus.py)
  block('rathaus', layout.rathaus.x, layout.rathaus.z, layout.rathaus.w, layout.rathaus.d, TOWN_HEIGHT, TOWN_HEIGHT + 20);
  block('rathaus', layout.rathaus.x + 4.95, layout.rathaus.z + 8.55, 5.4, 5.4, TOWN_HEIGHT, TOWN_HEIGHT + 38);
  signs.push(
    { key: 'tischlerei', position: workshopSign },
    { key: 'markt', position: new THREE.Vector3(layout.stalls[1].x + 2.5, TOWN_HEIGHT + 4.2, layout.market.z - 7) },
    { key: 'karren', position: cartSign, shown: () => game.state.trip !== null },
    { key: 'rathaus', position: new THREE.Vector3(layout.rathaus.x + 7.4, TOWN_HEIGHT + 22.5, layout.rathaus.z) },
  );

  startGame(params.has('neu'));
  ui = new Interface({
    game: () => game,
    speed: () => speed,
    setSpeed: (value) => { speed = value; },
    newGame: () => { startGame(true); save(); },
    save,
    focus,
    unfocus,
    follow,
    following: () => following,
    sleep,
    settings: () => settings,
    setSetting: (key, value) => {
      if (!change(settings, key, value)) return false;
      if (key === 'turmuhr') town.setRealClock(value === 'echt');
      if (isGraphics(key)) {
        graphics.apply(settings);
        textureLibrary.apply(settings.texturen);
      }
      return saveSettings(store, settings);
    },
    remembers: () => store !== null,
    renderInfo: () => graphics.info(),
  });
  window.addEventListener('pagehide', save);
  document.body.dataset.ready = 'true';
}).catch((error) => {
  console.error(error);
  loader?.classList.add('fehler');
  loading(0, 'Das Spiel konnte nicht geladen werden. Bitte lade die Seite neu.');
});

let bench = null; // Messfahrt (?messen), beginnt, sobald die Stadt steht
const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);

  if (bench) {
    flight = null;
    following = false;
    bench.begin();
    if (bench.done) {
      window.coepenick.messung = bench.result;
      bench = null;
    }
  }

  if (flight) {
    flight.t = Math.min(1, flight.t + dt / 1.3);
    const k = flight.t * flight.t * (3 - 2 * flight.t);
    camera.position.lerpVectors(flight.fromEye, flight.eye, k);
    controls.target.lerpVectors(flight.fromTarget, flight.target, k);
    if (flight.t >= 1) flight = null;
  }
  panByKeys(dt);
  followCart(dt);
  controls.update();
  controls.target.y = Math.max(controls.target.y, -1);
  camera.position.y = Math.max(camera.position.y, 0.6);

  if (game && settings.nachtsprung && speed > 0 && !sleeping && (game.hours >= 23 || game.hours < 5)) sleep();
  if (game) {
    // Feste Zeitschritte; der Rest wandert als Anteil in die Darstellung; während des Nachtsprungs steht die Uhr
    pending += sleeping ? 0 : dt * speed * TICKS_PER_SECOND;
    const steps = Math.min(Math.floor(pending), MAX_TICKS_PER_FRAME);
    pending -= Math.floor(pending);
    for (let i = 0; i < steps; i++) game.tick();
    dayNight.setTime(game.hours + pending / TICKS_PER_HOUR);
    agents.update(game, pending, dt, speed);
    town.setWorkshop(game.state.workshop);
    town.setGrowth(game.state.growth);
    routes.update(game, pending, dt, renderer.toneMappingExposure);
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

  graphics.render();
  bench?.end();

  // Der Ladebildschirm fällt erst, wenn die fertige Stadt wirklich gezeichnet ist
  if (game && loader && framesReady++ === 2) {
    loading(1, 'Willkommen in Coepenick.');
    loader.classList.add('fertig');
    document.body.dataset.shown = 'true';
    setTimeout(() => loader.remove(), 900);
    if (measuring) {
      const info = graphics.info();
      bench = new Messfahrt(renderer, camera, controls, TOUR.map((name) => ({ name, eye: VIEWS[name][0], target: VIEWS[name][1] })), {
        grafik: settings.grafik,
        uhrzeit: Number(startHour),
        tage: Number(params.get('tage')) || 0,
        bild: { breite: info.width, hoehe: info.height, abtastung: info.samples, schattenkarte: info.shadow },
      });
    }
  }
});

// Für Tests und zum Ausprobieren in der Konsole
window.coepenick = {
  scene, camera, controls, dayNight, river, graphics, renderer, TOWN_HEIGHT,
  get game() { return game; },
  get ui() { return ui; },
  get agents() { return agents; },
  follow,
  sleep,
  setSpeed(value) { speed = value; },
};
