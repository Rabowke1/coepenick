// Fahrweg der Fuhre auf der Karte: ein gestricheltes Band auf dem Pflaster, das
// in Fahrtrichtung läuft. Der Rest des Wegs leuchtet, das zurückgelegte Stück
// verblasst; hinter Häusern scheint das Band schwach durch. Am Ziel pulsiert
// ein Ring.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

const WIDTH = 0.42;
const LIFT = 0.15;
const SPACING = 1.2; // höchstens so weit liegen zwei Stützpunkte des Bands auseinander
const GOLD = new THREE.Color(0xffc24d);

const VERTEX = /* glsl */ `
  attribute float aDist;
  attribute float aSide;
  varying float vDist;
  varying float vSide;
  void main() {
    vDist = aDist;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uGain;
  uniform float uOpacity;
  uniform float uOffset;
  uniform float uTraveled;
  uniform float uMoving;
  varying float vDist;
  varying float vSide;
  void main() {
    float cell = fract((vDist - uOffset) / 2.4);
    float dash = smoothstep(0.0, 0.05, cell) * (1.0 - smoothstep(0.56, 0.61, cell));
    float edge = 1.0 - smoothstep(0.55, 1.0, abs(vSide));
    float ahead = smoothstep(-0.3, 0.3, vDist - uTraveled);
    // voraus: kräftige Striche; zurückgelegt: dünne, blasse Spur; geplant: ruhende Striche
    float alpha = mix(0.16 * (1.0 - smoothstep(0.2, 0.5, abs(vSide))), dash * edge * mix(0.6, 1.0, uMoving), ahead);
    gl_FragColor = vec4(uColor * uGain, alpha * uOpacity);
  }
`;

function ribbonMaterial(shared, opacity, depthTest) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uOpacity: { value: opacity } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/** Band entlang des Linienzugs [x0, z0, x1, z1, …], dem Gelände folgend. */
function ribbonGeometry(points) {
  // dichter abtasten, damit das Band Geländewellen folgt
  const path = [];
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [ax, az, bx, bz] = [points[i], points[i + 1], points[i + 2], points[i + 3]];
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SPACING));
    for (let k = 0; k < parts; k++) path.push(ax + ((bx - ax) * k) / parts, az + ((bz - az) * k) / parts);
  }
  path.push(points[points.length - 2], points[points.length - 1]);

  const count = path.length / 2;
  const position = new Float32Array(count * 6);
  const dist = new Float32Array(count * 2);
  const side = new Float32Array(count * 2);
  const index = [];
  let length = 0;
  for (let i = 0; i < count; i++) {
    const x = path[i * 2];
    const z = path[i * 2 + 1];
    const before = Math.max(i - 1, 0);
    const after = Math.min(i + 1, count - 1);
    if (i > 0) length += Math.hypot(x - path[before * 2], z - path[before * 2 + 1]);
    // Querrichtung aus den Nachbarpunkten: weiche Ecken ohne Lücken
    let dx = path[after * 2] - path[before * 2];
    let dz = path[after * 2 + 1] - path[before * 2 + 1];
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    for (const [k, sign] of [[0, -1], [1, 1]]) {
      const px = x - dz * sign * WIDTH * 0.5;
      const pz = z + dx * sign * WIDTH * 0.5;
      position.set([px, heightAt(px, pz) + LIFT, pz], (i * 2 + k) * 3);
      dist[i * 2 + k] = length;
      side[i * 2 + k] = sign;
    }
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  // Normalen nach oben: Die Umgebungsverdeckung (GTAO) zeichnet auch dieses Band in ihren
  // Normalenpuffer; ohne Normalen rechnet sie dort Unsinn und schwärzt das Band.
  const normal = new Float32Array(count * 6);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('aDist', new THREE.BufferAttribute(dist, 1));
  geometry.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geometry.setIndex(index);
  return geometry;
}

export function createRouteOverlay(scene) {
  const shared = {
    uColor: { value: GOLD },
    uGain: { value: 1 },
    uOffset: { value: 0 },
    uTraveled: { value: 0 },
    uMoving: { value: 0 },
  };
  const group = new THREE.Group();
  group.visible = false;
  // einmal verdeckt gezeichnet, einmal blass durch alles hindurch
  const ribbons = [ribbonMaterial(shared, 1, true), ribbonMaterial(shared, 0.26, false)].map((material, i) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 20 + i;
    group.add(mesh);
    return mesh;
  });

  const ringMaterial = new THREE.MeshBasicMaterial({ color: GOLD.clone(), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 48).rotateX(-Math.PI / 2), ringMaterial);
  ring.renderOrder = 22;
  group.add(ring);
  scene.add(group);

  let shown = null; // der Linienzug, aus dem das Band zuletzt gebaut wurde
  let clock = 0;

  return {
    /**
     * @param game     Simulation
     * @param alpha    Anteil des laufenden Zeitschritts, 0..1
     * @param dt       Sekunden seit dem letzten Bild
     * @param exposure Belichtung der Szene – das Band soll bei Tag und Nacht gleich hell wirken
     */
    update(game, alpha, dt, exposure) {
      const route = game.tripRoute();
      group.visible = route !== null;
      if (!route) {
        shown = null;
        return;
      }
      if (route.points !== shown) {
        shown = route.points;
        const geometry = ribbonGeometry(route.points);
        ribbons[0].geometry.dispose();
        for (const ribbon of ribbons) ribbon.geometry = geometry;
        const x = route.points[route.points.length - 2];
        const z = route.points[route.points.length - 1];
        ring.position.set(x, heightAt(x, z) + LIFT, z);
      }
      clock += dt;
      const carter = game.carter;
      const behind = carter ? Math.hypot(carter.x - carter.px, carter.z - carter.pz) * (1 - alpha) : 0;
      const gain = 1.15 / Math.max(exposure, 0.05);
      shared.uGain.value = gain;
      shared.uMoving.value = route.moving ? 1 : 0;
      shared.uTraveled.value = route.moving ? route.traveled - behind : -1;
      if (route.moving) shared.uOffset.value = (shared.uOffset.value + dt * 1.6) % 2.4;

      const pulse = (clock * 0.7) % 1;
      ring.scale.setScalar(0.9 + pulse * 1.5);
      ringMaterial.opacity = (1 - pulse) * 0.85;
      ringMaterial.color.copy(GOLD).multiplyScalar(gain);
    },
  };
}
