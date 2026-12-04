// Stadtbewohner, Gesinde und Karren. Die Simulation (src/sim) liefert Ort,
// Blickrichtung und Tätigkeit; hier entstehen daraus Instanzen mit Geh- und
// Arbeitsbewegung im Shader.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CART_HITCH } from '../sim/game.ts';
import { heightAt } from './terrain.js';

// Materialnamen der Figuren: "<Körperteil>__<Farbrolle>" (siehe assets/figures)
const PARTS = { rumpf: 0, bein_l: 1, bein_r: 2, arm_l: 3, arm_r: 4 };
const ROLES = { haut: 0, kleid: 1, hose: 2, haar: 3, hut: 4, leder: 5, leinen: 6 };
const CAPACITY = 160; // je Geschlecht; mit dem Zuzug wächst die Stadt um bis zu 70 Leute
const STRIDE = (Math.PI * 2) / 1.5; // ein Doppelschritt je 1,5 m

const DRESS = [0x8a3b2a, 0x3f5d82, 0x5b6b3a, 0x8a6a3a, 0x6b4a6b, 0x9a8a6a, 0x4f4f58, 0x7a4a2a, 0xa5562f, 0x2f5a52];
const HOSE = [0x5a4a3a, 0x3a3a40, 0x6b5a3a, 0x4a3a2a, 0x54503e];
const HAIR = [0x3a2a1c, 0x5b3d24, 0x8a6a3a, 0xb8a070, 0x77736c, 0x2a2420];
const SKIN = [0xd9a886, 0xe0b596, 0xc99a78, 0xd4a07c];
const STAFF_DRESS = 0xc79a3a; // das Gesinde der Werkstatt trägt Ocker
const BUILDER_DRESS = 0x3f5a73; // Zimmerleute auf der Baustelle tragen Blau
const COUNCIL_DRESS = [0x5a1a1f, 0x1f1d24, 0x2c3a2a]; // Ratsherren in Weinrot, Schwarz und Dunkelgrün

/** Verschmilzt die Teile einer Figur zu einem Netz und merkt je Ecke Körperteil und Farbrolle. */
function figureGeometry(gltf) {
  const pieces = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!node.isMesh) return;
    const [part, role] = node.material.name.split('__');
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    const count = geometry.attributes.position.count;
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(count).fill(PARTS[part]), 1));
    geometry.setAttribute('aRole', new THREE.Float32BufferAttribute(new Float32Array(count).fill(ROLES[role]), 1));
    pieces.push(geometry);
  });
  return mergeGeometries(pieces);
}

/** @param stride größter Ausschlag der Beine in Bogenmaß – unter einem Rock kleiner */
function figureMaterial(time, stride) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uStride = { value: stride };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float aPart;
        attribute float aRole;
        attribute vec3 aDress;
        attribute vec3 aHose;
        attribute vec3 aHair;
        attribute vec3 aSkin;
        attribute vec4 aMotion; // Schrittphase, Gehen 0..1, Arbeiten 0..1, Versatz
        uniform float uTime;
        uniform float uStride;
        varying vec3 vTint;

        // Drehwinkel des Körperteils um die Querachse und Höhe des Gelenks
        float limb(out float pivot) {
          float stride = sin(aMotion.x) * uStride * aMotion.y;
          float work = aMotion.z;
          float beat = sin(uTime * 5.0 + aMotion.w);
          pivot = 0.9;
          if (aPart < 0.5) return work * (0.1 + 0.05 * beat);
          if (aPart < 1.5) return -stride;
          if (aPart < 2.5) return stride;
          pivot = 1.42;
          float arm = sin(aMotion.x) * 0.45 * aMotion.y;
          if (aPart < 3.5) return arm * (1.0 - work) + work * (-1.05 + 0.4 * beat);
          return -arm * (1.0 - work) + work * (-1.05 - 0.4 * beat);
        }
        vec3 turn(vec3 p, float angle) {
          float s = sin(angle), c = cos(angle);
          return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
        }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
        float pivot;
        float angle = limb(pivot);
        objectNormal = turn(objectNormal, angle);`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        transformed.y -= pivot;
        transformed = turn(transformed, angle);
        transformed.y += pivot + abs(sin(aMotion.x)) * 0.035 * aMotion.y;
        vTint = aRole < 0.5 ? aSkin : aRole < 1.5 ? aDress : aRole < 2.5 ? aHose : aRole < 3.5 ? aHair
              : aRole < 4.5 ? aHose * 0.75 : aRole < 5.5 ? vec3(0.03, 0.02, 0.015) : vec3(0.78, 0.72, 0.58);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;');
  };
  material.customProgramCacheKey = () => 'figur';
  return material;
}

function createCrowd(scene, gltf, time, stride) {
  const geometry = figureGeometry(gltf);
  const attributes = {};
  for (const [name, size] of [['aDress', 3], ['aHose', 3], ['aHair', 3], ['aSkin', 3], ['aMotion', 4]]) {
    attributes[name] = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size);
    attributes[name].setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attributes[name]);
  }
  const mesh = new THREE.InstancedMesh(geometry, figureMaterial(time, stride), CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  return { mesh, attributes, used: 0 };
}

const lerpAngle = (from, to, t) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

export async function createAgents(scene) {
  const loader = new GLTFLoader();
  const [man, woman, cartModel] = await Promise.all(
    ['figures/mann', 'figures/frau', 'props/karren'].map((name) => loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`)),
  );
  const time = { value: 0 };
  const crowds = [createCrowd(scene, man, time, 0.62), createCrowd(scene, woman, time, 0.22)];

  const cart = cartModel.scene;
  const cargo = [];
  cart.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = node.receiveShadow = true;
    if (node.material.name.startsWith('ladung')) cargo.push(node);
  });
  scene.add(cart);
  let cartHeading = null;
  const cartPosition = new THREE.Vector3();

  const memory = new Map(); // je Figur: geglättete Richtung, Schrittphase, Bewegungsanteile
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const pick = (list, value) => list[Math.floor(value * list.length) % list.length];

  return {
    /** Ort des Karrens in der Szene, für Schild und Kamera */
    cartPosition,
    /**
     * @param game  Simulation
     * @param alpha Anteil des laufenden Zeitschritts, 0..1
     * @param dt    Sekunden seit dem letzten Bild
     * @param pace  Spielgeschwindigkeit (0 = Pause), bremst und treibt die Arbeitsbewegung
     */
    update(game, alpha, dt, pace) {
      time.value += dt * Math.min(pace, 3);
      for (const crowd of crowds) crowd.used = 0;
      const blend = Math.min(1, dt * 9);
      let carter = null;

      for (const agent of game.state.agents) {
        const crowd = crowds[agent.female ? 1 : 0];
        if (crowd.used >= CAPACITY) continue;
        const i = crowd.used++;
        const x = agent.px + (agent.x - agent.px) * alpha;
        const z = agent.pz + (agent.z - agent.pz) * alpha;
        let m = memory.get(agent.id);
        if (!m) {
          m = { x, z, heading: agent.heading, phase: agent.look * 6.28, walk: 0, work: 0, slot: -1 };
          memory.set(agent.id, m);
        }
        m.phase += Math.min(Math.hypot(x - m.x, z - m.z), 2) * STRIDE;
        m.x = x;
        m.z = z;
        m.heading = lerpAngle(m.heading, agent.heading, blend);
        m.walk += ((agent.route ? 1 : 0) - m.walk) * blend;
        m.work += ((agent.act === 'arbeitet' ? 1 : 0) - m.work) * blend;
        if (agent.role === 'knecht') carter = m;

        const size = agent.inside ? 0 : 0.95 + (agent.look * 7.3 % 1) * 0.1;
        dummy.position.set(x, heightAt(x, z) + 0.06, z);
        dummy.rotation.set(0, m.heading, 0);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        crowd.mesh.setMatrixAt(i, dummy.matrix);
        crowd.attributes.aMotion.setXYZW(i, m.phase, m.walk, m.work, agent.look * 40);

        if (m.slot !== i) {
          // Farben nur neu schreiben, wenn die Figur ihren Platz im Puffer wechselt
          m.slot = i;
          const staff = agent.role === 'geselle' || agent.role === 'lehrling' || agent.role === 'knecht';
          const look = (n) => (agent.look * n) % 1;
          const set = (name, hex) => {
            color.set(hex);
            crowd.attributes[name].setXYZ(i, color.r, color.g, color.b);
            crowd.attributes[name].needsUpdate = true;
          };
          set('aDress', staff ? STAFF_DRESS : agent.role === 'zimmermann' ? BUILDER_DRESS
            : agent.role === 'ratsherr' ? pick(COUNCIL_DRESS, look(13)) : pick(DRESS, look(13)));
          set('aHose', pick(HOSE, look(29)));
          set('aHair', pick(HAIR, look(47)));
          set('aSkin', pick(SKIN, look(71)));
        }
      }
      for (const crowd of crowds) {
        crowd.mesh.count = crowd.used;
        crowd.mesh.instanceMatrix.needsUpdate = true;
        crowd.attributes.aMotion.needsUpdate = true;
      }

      // Karren: hängt am Knecht oder steht vor der Werkstatt
      const state = game.state.cart;
      const pivot = game.cartPivot;
      const target = state.attached && carter ? carter.heading : state.heading;
      cartHeading = cartHeading === null ? target : lerpAngle(cartHeading, target, Math.min(1, dt * 4));
      const px = pivot.px + (pivot.x - pivot.px) * alpha;
      const pz = pivot.pz + (pivot.z - pivot.pz) * alpha;
      const cx = px - Math.sin(cartHeading) * CART_HITCH;
      const cz = pz - Math.cos(cartHeading) * CART_HITCH;
      cart.position.set(cx, heightAt(cx, cz) + 0.05, cz);
      cart.rotation.y = cartHeading;
      cartPosition.copy(cart.position);
      for (const mesh of cargo) mesh.visible = state.loaded;
    },
  };
}
