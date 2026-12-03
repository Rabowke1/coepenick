// Technik-Demo: Stadt am Fluss mit Tag-Nacht-Wechsel. Noch keine Spiellogik – siehe PLAN.md.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DayNight } from './world/sky.js';
import { createTerrain, TOWN_HEIGHT } from './world/terrain.js';
import { createTown } from './world/town.js';
import { River } from './world/water.js';

// Adresszeile: ?zeit=19.5 (Uhrzeit) · ?tempo=0 (Spielstunden je Sekunde)
//              ?blick=markt|tischlerei|fluss|nordufer · ?q=niedrig (halbe Schattenkarte, Pixelverhältnis 1)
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
  stadt: [[-70, 45, 95], [-10, 0, 5]],
  markt: [[13, 5.5, 23], [-10, 6.5, 0]],
  tischlerei: [[63, 8, 19], [50, 3.5, -4]],
  fluss: [[38, 4.2, -50], [-80, 0, -73]],
  nordufer: [[6, 3.4, -85], [-2, 7, -30]],
};
const [eye, target] = VIEWS[params.get('blick')] ?? VIEWS.stadt;
const vector = (name, fallback) => params.get(name)?.split(',').map(Number) ?? fallback; // ?auge=x,y,z&ziel=x,y,z
camera.position.set(...vector('auge', eye));
controls.target.set(...vector('ziel', target));

const dayNight = new DayNight(scene, renderer, lowQuality ? 2048 : 4096);
dayNight.setTime(Number(params.get('zeit') ?? 9));
scene.add(createTerrain());
const river = new River();
scene.add(river.mesh);

const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lowQuality ? 0 : 4 }),
);
composer.addPass(new RenderPass(scene, camera));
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

// Zeitleiste
let hoursPerSecond = Number(params.get('tempo') ?? 0.04);
const clock = document.getElementById('clock');
const slider = document.getElementById('hours');
const speedButtons = [...document.querySelectorAll('#time button')];
const showSpeed = () => {
  for (const button of speedButtons) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === hoursPerSecond));
  }
};
for (const button of speedButtons) {
  button.addEventListener('click', () => {
    hoursPerSecond = Number(button.dataset.speed);
    showSpeed();
  });
}
slider.addEventListener('input', () => dayNight.setTime(Number(slider.value)));
showSpeed();

createTown(scene).then((created) => {
  town = created;
  resize();
  document.body.dataset.ready = 'true';
});

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1);

  controls.update();
  controls.target.y = Math.max(controls.target.y, -1);
  camera.position.y = Math.max(camera.position.y, 0.6);

  dayNight.update(dt, hoursPerSecond, controls.target, camera);
  town?.update(dayNight, dt);
  river.update(dayNight.elapsed, dayNight);
  bloom.threshold = dayNight.bloomThreshold;
  clock.textContent = `${dayNight.clock} Uhr`;
  if (document.activeElement !== slider) slider.value = String(dayNight.hours);

  renderer.shadowMap.needsUpdate = true;
  river.renderPasses(renderer, scene, camera, dayNight);
  composer.render();
});

// Für Tests und zum Ausprobieren in der Konsole
window.coepenick = { scene, camera, controls, dayNight, river, TOWN_HEIGHT };
