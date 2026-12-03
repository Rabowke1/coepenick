// Gelände mit eingeschnittenem Flussbett. Die Stadt liegt eben um den Ursprung,
// der Fluss zieht nördlich (bei negativem z) von West nach Ost vorbei.
import * as THREE from 'three';
import { fbm, smoothstep } from './noise.js';

export const WATER_LEVEL = 0;
export const TOWN_HEIGHT = 1.6;
export const WORLD_RADIUS = 1000;

const RIVER_HALF_WIDTH = 15;
const BANK_WIDTH = 9;
const BED_DEPTH = 3.2;

const riverCurve = new THREE.CatmullRomCurve3(
  [
    [-1000, -95], [-700, -60], [-450, -90], [-260, -82], [-170, -60], [-90, -74], [-20, -62],
    [50, -70], [130, -56], [200, -78], [270, -64], [450, -85], [700, -55], [1000, -80],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z)),
);

const RIVER_SAMPLES = 640;

/** Abgetastete Flussmitte: Punkte, Fließrichtung und Lauflänge. */
export const riverPath = (() => {
  const points = riverCurve.getSpacedPoints(RIVER_SAMPLES);
  const tangents = points.map((_, i) => riverCurve.getTangentAt(i / RIVER_SAMPLES).setY(0).normalize());
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  return { points, tangents, lengths };
})();

/** Abstand zur Flussmitte. Jenseits von etwa 60 m nur noch eine Näherung. */
export function riverDistance(x, z) {
  const pts = riverPath.points;
  // Der Fluss verläuft monoton in x – per Binärsuche das nächste Stück finden.
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].x < x) lo = mid;
    else hi = mid;
  }
  const from = Math.max(0, lo - 18);
  const to = Math.min(pts.length - 1, lo + 18);
  let best = Infinity;
  for (let i = from; i < to; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    let t = ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (a.x + abx * t);
    const dz = z - (a.z + abz * t);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** 0 in der Stadt, 1 in der Wildnis. */
export const wilderness = (x, z) => smoothstep(150, 320, Math.hypot(x, z - 35));

// Felder vor der Stadt: Streifenfluren aus Weizen, Roggen, Flachs, Weide und Brache
const CROPS = [0xb9a24e, 0xa8a05a, 0x7f9f9a, 0x8aa04c, 0x8a7350];
const FIELD_BLOCKS = [
  { x0: -125, x1: 125, z0: 138, z1: 205, alongX: true },
  { x0: -238, x1: -162, z0: -5, z1: 118, alongX: false },
  { x0: 162, x1: 238, z0: -5, z1: 118, alongX: false },
];
const STRIP = 30;

/** Farbe des Feldes an dieser Stelle oder null, wenn dort kein Feld liegt. */
export function fieldAt(x, z) {
  for (let b = 0; b < FIELD_BLOCKS.length; b++) {
    const block = FIELD_BLOCKS[b];
    if (x < block.x0 || x > block.x1 || z < block.z0 || z > block.z1) continue;
    const along = block.alongX ? x - block.x0 : z - block.z0;
    if (along % STRIP < 1.6) return null; // Feldrain
    return CROPS[(Math.floor(along / STRIP) * 3 + b * 2) % CROPS.length];
  }
  return null;
}

export function heightAt(x, z) {
  const d = riverDistance(x, z);
  const bank = smoothstep(RIVER_HALF_WIDTH * 0.35, RIVER_HALF_WIDTH + BANK_WIDTH, d);
  const wild = wilderness(x, z);
  const hills = (fbm(x * 0.006 + 40, z * 0.006 + 17, 4) - 0.45) * 22 * wild;
  const bumps = (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 0.9 * wild; // die Stadt selbst liegt eben
  const land = Math.max(TOWN_HEIGHT + hills + bumps, 0.7);
  const bed = -BED_DEPTH + (fbm(x * 0.07 + 9, z * 0.07, 3) - 0.5) * 1.6;
  return bed + (land - bed) * bank;
}

const COLORS = {
  bed: new THREE.Color(0x3d3a2a),
  sand: new THREE.Color(0xc4b68c),
  grassA: new THREE.Color(0x5b7a34),
  grassB: new THREE.Color(0x7a8c45),
  forest: new THREE.Color(0x3e5a2c),
  earth: new THREE.Color(0x7d6a4a),
};

export function createTerrain() {
  const N = 440;
  const count = (N + 1) * (N + 1);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  // Gitter in der Mitte fein (ca. 1,4 m), nach außen immer gröber.
  const warp = (u) => 300 * u + 700 * u ** 5;
  const color = new THREE.Color();
  const crop = new THREE.Color();

  let p = 0;
  for (let j = 0; j <= N; j++) {
    const z = warp((j / N) * 2 - 1);
    for (let i = 0; i <= N; i++) {
      const x = warp((i / N) * 2 - 1);
      const h = heightAt(x, z);
      positions[p] = x;
      positions[p + 1] = h;
      positions[p + 2] = z;

      const patch = fbm(x * 0.035, z * 0.035, 3);
      const wild = wilderness(x, z);
      color.copy(COLORS.grassA).lerp(COLORS.grassB, smoothstep(0.35, 0.65, patch));
      color.lerp(COLORS.forest, wild * smoothstep(0.3, 0.7, fbm(x * 0.012 + 5, z * 0.012, 3)));
      color.lerp(COLORS.earth, (1 - wild) * smoothstep(0.5, 0.75, fbm(x * 0.09, z * 0.09 + 30, 2)) * 0.8);
      const field = fieldAt(x, z);
      if (field !== null) color.lerp(crop.setHex(field), 0.82);
      color.lerp(COLORS.sand, 1 - smoothstep(0.25, 1.1, h + (patch - 0.5) * 0.5));
      color.lerp(COLORS.bed, 1 - smoothstep(-1.4, -0.2, h));
      const grain = 0.9 + 0.2 * fbm(x * 0.6, z * 0.6, 2);
      colors[p] = color.r * grain;
      colors[p + 1] = color.g * grain;
      colors[p + 2] = color.b * grain;
      p += 3;
    }
  }

  const index = new Uint32Array(N * N * 6);
  let k = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + 1;
      const c = a + N + 1;
      const d = c + 1;
      index[k++] = a; index[k++] = c; index[k++] = b;
      index[k++] = b; index[k++] = c; index[k++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  mesh.receiveShadow = true;
  mesh.name = 'gelaende';
  return mesh;
}
