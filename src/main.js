// Technik-Demo: lädt ein per Blender-MCP erzeugtes Asset und stellt damit
// einen kleinen Marktplatz. Noch keine Spiellogik – siehe PLAN.md.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c9e8);
scene.fog = new THREE.Fog(0xa9c9e8, 90, 220);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 400);
camera.position.set(38, 34, 50);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 12;
controls.maxDistance = 120;
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6b5a3c, 1.1));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
sun.position.set(-40, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 160 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.08;
scene.add(sun);

// Boden: Wiese, gepflasterter Markt, ein Streifen Dahme
const flat = (w, d, color, y, x = 0, z = 0) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ color, roughness: 1 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
};
flat(400, 400, 0x7a8f55, 0);
flat(38, 24, 0x9b9384, 0.02);
flat(400, 30, 0x4f7896, 0.03, 0, -52).material.roughness = 0.25;

// Häuser rund um den Markt: [x, z, Drehung, Breitenfaktor, Putzfarbe]
const plots = [
  [-13.5, -17, 0, 1.0, 0xe9dfc6], [-4.5, -17, 0, 0.9, 0xe3d2a8], [4.5, -17, 0, 1.1, 0xe9dfc6], [13.5, -17, 0, 0.95, 0xd9c7a0],
  [-13.5, 17, Math.PI, 1.05, 0xe3d2a8], [-4.5, 17, Math.PI, 0.95, 0xe9dfc6], [4.5, 17, Math.PI, 1.0, 0xd9c7a0], [13.5, 17, Math.PI, 0.9, 0xe9dfc6],
  [-24, -5, Math.PI / 2, 1.0, 0xd9c7a0], [-24, 5, Math.PI / 2, 1.1, 0xe9dfc6],
  [24, -5, -Math.PI / 2, 0.95, 0xe3d2a8], [24, 5, -Math.PI / 2, 1.0, 0xe9dfc6],
];

new GLTFLoader().load('/models/buildings/fachwerkhaus.glb', (gltf) => {
  for (const [x, z, rot, widen, plaster] of plots) {
    const house = gltf.scene.clone();
    house.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = node.receiveShadow = true;
      if (node.material.name === 'putz') {
        node.material = node.material.clone();
        node.material.color.setHex(plaster);
      }
    });
    house.position.set(x, 0, z);
    house.rotation.y = rot;
    house.scale.set(widen, 1, 1);
    scene.add(house);
  }
  document.body.dataset.ready = 'true';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
