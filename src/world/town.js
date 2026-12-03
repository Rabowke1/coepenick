// Bebauung und Bewuchs: Häuser um den Markt, Bäume in der Umgebung.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from './noise.js';
import { heightAt, riverDistance, wilderness, TOWN_HEIGHT } from './terrain.js';

// [x, z, Drehung, Breitenfaktor, Putzfarbe] – Vorderseite zeigt bei Drehung 0 nach +z
const PLOTS = [
  [-13.5, -17, 0, 1.0, 0xe9dfc6], [-4.5, -17, 0, 0.9, 0xe3d2a8], [4.5, -17, 0, 1.1, 0xe9dfc6], [13.5, -17, 0, 0.95, 0xd9c7a0],
  [-13.5, 17, Math.PI, 1.05, 0xe3d2a8], [-4.5, 17, Math.PI, 0.95, 0xe9dfc6], [4.5, 17, Math.PI, 1.0, 0xd9c7a0], [13.5, 17, Math.PI, 0.9, 0xe9dfc6],
  [-24, -5, Math.PI / 2, 1.0, 0xd9c7a0], [-24, 5, Math.PI / 2, 1.1, 0xe9dfc6],
  [24, -5, -Math.PI / 2, 0.95, 0xe3d2a8], [24, 5, -Math.PI / 2, 1.0, 0xe9dfc6],
  // Uferzeile, mit Blick auf den Fluss
  [-22, -31, Math.PI, 1.0, 0xe3d2a8], [-12.5, -31, Math.PI, 0.9, 0xe9dfc6], [-3, -31, Math.PI, 1.05, 0xd9c7a0],
  [7, -31, Math.PI, 0.95, 0xe9dfc6], [16.5, -31, Math.PI, 1.0, 0xe3d2a8],
];
const LANTERNS = [0, 3, 5, 9, 11, 13, 16]; // Häuser, vor deren Tür nachts Licht auf die Gasse fällt
const WINDOW_GLOW = new THREE.Color(1.0, 0.56, 0.22);

function scatterTrees(scene, gltf, transforms) {
  const dummy = new THREE.Object3D();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    const instanced = new THREE.InstancedMesh(node.geometry, node.material, transforms.length);
    transforms.forEach(([x, y, z, rotation, scale], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix.multiply(node.matrixWorld));
    });
    instanced.castShadow = instanced.receiveShadow = true;
    instanced.computeBoundingSphere();
    scene.add(instanced);
  });
}

export async function createTown(scene) {
  const loader = new GLTFLoader();
  const [house, oak, pine] = await Promise.all(
    ['buildings/fachwerkhaus', 'nature/laubbaum', 'nature/kiefer'].map((name) => loader.loadAsync(`/models/${name}.glb`)),
  );
  const rng = mulberry32(1232);

  // Marktpflaster
  const market = new THREE.Mesh(
    new THREE.BoxGeometry(38, 0.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x8f887a, roughness: 0.9 }),
  );
  market.position.set(0, TOWN_HEIGHT - 0.1, 0);
  market.receiveShadow = true;
  scene.add(market);

  const homes = [];
  PLOTS.forEach(([x, z, rotation, widen, plaster], index) => {
    const model = house.scene.clone();
    let windows = null;
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = node.receiveShadow = true;
      if (node.material.name === 'putz') {
        node.material = node.material.clone();
        node.material.color.setHex(plaster);
      } else if (node.material.name === 'fenster') {
        windows = node.material = node.material.clone();
        windows.emissive.copy(WINDOW_GLOW);
        windows.emissiveIntensity = 0;
      }
    });
    model.position.set(x, heightAt(x, z) - 0.05, z);
    model.rotation.y = rotation;
    model.scale.set(widen, 1, 1);
    scene.add(model);

    let lantern = null;
    if (LANTERNS.includes(index)) {
      lantern = new THREE.PointLight(0xffa24a, 0, 22, 1.8);
      lantern.position.set(x + Math.sin(rotation) * 5.6, TOWN_HEIGHT + 2.4, z + Math.cos(rotation) * 5.6);
      scene.add(lantern);
    }
    // Jedes Haus zündet und löscht sein Licht zu einer etwas anderen Zeit.
    homes.push({ windows, lantern, lightsOn: 0.2 + rng() * 0.6, bedtime: 21.5 + rng() * 4, glow: 0 });
  });

  // Bäume: dicht am anderen Ufer und in der Wildnis, licht am Stadtrand
  const oaks = [];
  const pines = [];
  for (let i = 0; i < 3400; i++) {
    const x = (rng() * 2 - 1) * 400;
    const z = -340 + rng() * 600;
    const roll = rng();
    const kind = rng();
    const rotation = rng() * Math.PI * 2;
    const scale = 0.75 + rng() * 0.6;
    if (Math.abs(x) < 36 && z > -41 && z < 31) continue;
    const river = riverDistance(x, z);
    if (river < 27) continue;
    const beyondRiver = z < -85;
    const density = beyondRiver ? 0.8 : 0.06 + 0.8 * wilderness(x, z) + (river < 40 ? 0.25 : 0);
    if (roll > density) continue;
    const y = heightAt(x, z);
    if (y < 0.8) continue;
    (kind < (beyondRiver ? 0.7 : 0.45) ? pines : oaks).push([x, y - 0.1, z, rotation, scale]);
  }
  scatterTrees(scene, oak, oaks);
  scatterTrees(scene, pine, pines);

  return {
    /** @param night 0..1, @param hours Uhrzeit, @param dt Sekunden */
    update(night, hours, dt) {
      const lateHours = hours < 12 ? hours + 24 : hours;
      for (const home of homes) {
        const awake = night > home.lightsOn && lateHours < home.bedtime;
        home.glow += ((awake ? 1 : 0) - home.glow) * Math.min(1, dt * 1.5);
        if (home.windows) home.windows.emissiveIntensity = home.glow * 3.2;
        if (home.lantern) home.lantern.intensity = home.glow * 28;
      }
    },
  };
}
