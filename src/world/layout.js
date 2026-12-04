// Stadtplan: aus Straßenzügen und festen Plätzen entstehen Grundstücke, Gärten,
// Marktstände und Bewuchs. Reine Daten ohne Three.js-Objekte – die spätere
// Wirtschaftssimulation greift auf dieselbe Liste von Gebäuden zu.
import * as THREE from 'three';
import { mulberry32, smoothstep } from './noise.js';
import { fieldAt, heightAt, riverDistance, wilderness, TOWN_HEIGHT } from './terrain.js';

export const MARKET = { x: 0, z: 6, w: 56, d: 36 };
export const RATHAUS = { x: -12, z: 2, rotation: 0, w: 15, d: 22 };
export const WELL = { x: 10, z: 12 };
const ANGER = { x: 34, z: 84, w: 40, d: 34 }; // Dorfanger mit Linden
const JETTY = { x: 4, z: -46.5 };

// Werkstätten der spielbaren Berufe: fester Platz, eigenes Modell.
// w/d = Grundstück, chimney in Modellkoordinaten (Vorderseite +z).
export const WORKSHOPS = [
  // lot: Grundstück relativ zum Haus – links Seitenhof und Werkhalle, dahinter der Hinterhof (siehe sim/workshop.ts)
  {
    kind: 'tischlerei', name: 'Tischlerei', x: 50, z: -5, rotation: 0, w: 12.6, d: 13, chimney: [-0.46, 9.29, -2.86],
    lot: { x: -3.35, z: -1.75, w: 19.3, d: 16.5 },
  },
];

// Straßen als Linienzüge [x, z] mit Breite in Metern; at: Ortsangabe für die Chronik
const STREET_DEFS = [
  { name: 'Lange Gasse West', at: 'an der westlichen Langen Gasse', width: 6, points: [[-165, 14], [-95, 9], [-28, 6]] },
  { name: 'Lange Gasse Ost', at: 'an der östlichen Langen Gasse', width: 6, points: [[28, 6], [85, 3], [165, 10]] },
  { name: 'Flussgasse', at: 'in der Flussgasse', width: 5, points: [[6, -12], [5, -38], [4, -47]] },
  { name: 'Kirchgasse', at: 'in der Kirchgasse', width: 5, points: [[-2, 24], [-4, 58], [-9, 122]] },
  { name: 'Uferweg', at: 'am Uferweg', width: 4.5, points: [[-125, -31], [-60, -35], [0, -38], [60, -38], [125, -31]] },
  { name: 'Hintergasse', at: 'in der Hintergasse', width: 4.5, points: [[-128, 56], [-58, 58], [-4, 58], [56, 57], [128, 52]] },
  { name: 'Westgasse', at: 'in der Westgasse', width: 4.5, points: [[-62, -35], [-61, 8], [-60, 58]] },
  { name: 'Ostgasse', at: 'in der Ostgasse', width: 4.5, points: [[62, -38], [61, 4], [60, 57]] },
];

// Gasse, die erst mit dem Wachstum der Stadt bebaut wird: vom Ende der Kirchgasse
// nach Westen und Osten, nördlich der Hintergasse bis an die Felder
const GROWTH_STREETS = [
  { name: 'Neue Gasse West', at: 'in der Neuen Gasse', width: 5, planned: true, points: [[-9, 123], [-50, 122], [-95, 118], [-138, 109]] },
  { name: 'Neue Gasse Ost', at: 'in der Neuen Gasse', width: 5, planned: true, points: [[-9, 123], [40, 122], [95, 115], [138, 101]] },
];
/** nördlichste Bebauung: dahinter liegen die Felder */
const NORTH_EDGE = 128;
const PLOT_NORTH_EDGE = 136;

// Hausvarianten: Straßenfront und Tiefe (mit Dachüberstand), Schornstein in Modellkoordinaten
const VARIANTS = {
  fachwerkhaus: { front: 7.4, depth: 9.4, chimney: [1.4, 9.1, -1.6] },
  buergerhaus: { front: 9.4, depth: 11.9, chimney: [1.91, 12.9, -1.93] },
  traufenhaus: { front: 11.4, depth: 7.9, chimney: [1.84, 8.9, 1.58] },
  kate: { front: 6.7, depth: 8.2, chimney: [1.24, 6.6, -1.23] },
  handwerkerhaus: { front: 9.7, depth: 7.2, chimney: [1.49, 8.46, 1.35] },
  scheune: { front: 8.2, depth: 11.2, chimney: null },
};
// Spielarten mit derselben Grundfläche (assets/buildings/*_b.py, giebelhaus, kaufmannshaus):
// Krüppelwalm, Zierfachwerk, Fensterläden, Vordach. Schornstein wie oben.
const ALTERNATES = {
  fachwerkhaus: { model: 'giebelhaus', chimney: [1.46, 9.12, -1.49] },
  buergerhaus: { model: 'kaufmannshaus', chimney: [1.91, 12.91, -1.93] },
  traufenhaus: { model: 'traufenhaus_b', chimney: [1.84, 8.9, 1.58] },
  kate: { model: 'kate_b', chimney: [1.24, 6.59, -1.23] },
  handwerkerhaus: { model: 'handwerkerhaus_b', chimney: [1.49, 8.46, 1.35] },
  scheune: { model: 'scheune_b', chimney: null },
};
/** alle Hausmodelle, die der Stadtplan verwenden kann */
export const HOUSE_MODELS = [...Object.keys(VARIANTS), ...Object.values(ALTERNATES).map((a) => a.model)];
// Farben je Haus: Ziegel vom frischen Rot bis zum verwitterten Braun, Stroh frisch bis vergraut,
// Balken in Braun, Ochsenblut und Schwarzbraun, Läden und Bretter
const TILES = [0xa4472f, 0x9a3c28, 0xb0563a, 0x8a4a36, 0x7f3a2c, 0xa85a40, 0x96503e];
const THATCH = [0xb39a5c, 0xa48c55, 0x9c8f6e, 0xbfa565, 0x8f7f58];
const TIMBER = [0x3f2a1c, 0x2e2118, 0x4a2a20, 0x5a2c1e, 0x35302c, 0x463222];
const SHUTTERS = [0x4f6a46, 0x3f5d82, 0x8a3b2a, 0x6b4a2b, 0xa8854a, 0x36503f];
const BOARDS = [0x5a4330, 0x4e3b2b, 0x665040, 0x544a40];
/** höchstens so viele Bauplätze für das Wachstum der Stadt */
export const MAX_PLOTS = 36;
const PLASTER = [0xe9dfc6, 0xe3d2a8, 0xd9c7a0, 0xe6d9b8, 0xd8b98a, 0xd3ab90, 0xc9cbb0, 0xf0ead8];
const AWNINGS = [0xb3262a, 0x2f5d8a, 0x4f7a3a, 0xc79a3a, 0xd9cdb0, 0x7a3b6b];

/** Gerichtetes Rechteck in der Ebene, für Überschneidungstests. */
function box(x, z, w, d, rotation = 0) {
  return { x, z, hw: w / 2, hd: d / 2, cos: Math.cos(rotation), sin: Math.sin(rotation) };
}

function corners(b, margin = 0) {
  const out = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = sx * (b.hw + margin);
    const lz = sz * (b.hd + margin);
    out.push([b.x + lx * b.cos + lz * b.sin, b.z - lx * b.sin + lz * b.cos]);
  }
  return out;
}

function overlaps(a, b, margin = 0) {
  const axes = [[a.cos, -a.sin], [a.sin, a.cos], [b.cos, -b.sin], [b.sin, b.cos]];
  const ca = corners(a, margin);
  const cb = corners(b);
  for (const [ax, az] of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const [x, z] of ca) { const p = x * ax + z * az; minA = Math.min(minA, p); maxA = Math.max(maxA, p); }
    for (const [x, z] of cb) { const p = x * ax + z * az; minB = Math.min(minB, p); maxB = Math.max(maxB, p); }
    if (maxA < minB || maxB < minA) return false;
  }
  return true;
}

function samplePath(points, spacing = 1.5) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.round(curve.getLength() / spacing));
  return curve.getSpacedPoints(n).map((p) => [p.x, p.z]);
}

function distanceToPath(path, x, z) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const abx = bx - ax, abz = bz - az;
    let t = ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    best = Math.min(best, Math.hypot(x - ax - abx * t, z - az - abz * t));
  }
  return best;
}

export function createLayout(seed = 1232) {
  const rng = mulberry32(seed);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const streets = STREET_DEFS.map((def) => ({ ...def, path: samplePath(def.points) }));

  const marketBox = box(MARKET.x, MARKET.z, MARKET.w, MARKET.d);
  const zones = [marketBox, box(ANGER.x, ANGER.z, ANGER.w, ANGER.d), box(JETTY.x, JETTY.z, 10, 10)];
  const houses = [];
  const gardens = [];
  const occupied = []; // Häuser und Gärten

  // Werkstätten zuerst – die übrige Bebauung weicht ihnen aus
  const workshops = WORKSHOPS.map((def) => {
    const cos0 = Math.cos(def.rotation);
    const sin0 = Math.sin(def.rotation);
    const { lot } = def;
    const footprint = box(def.x + lot.x * cos0 + lot.z * sin0, def.z - lot.x * sin0 + lot.z * cos0, lot.w, lot.d, def.rotation);
    occupied.push(footprint);
    const [cx, cy, cz] = def.chimney;
    const cos = Math.cos(def.rotation);
    const sin = Math.sin(def.rotation);
    return {
      ...def, footprint, color: PLASTER[0], lightsOn: 0.2, bedtime: 23,
      chimney: [def.x + cx * cos + cz * sin, TOWN_HEIGHT + cy, def.z - cx * sin + cz * cos],
    };
  });

  /** Abstand zur nächsten Straßenkante; negativ heißt auf der Straße. */
  const streetGap = (x, z, except) => {
    let best = Infinity;
    for (const street of streets) {
      if (street === except) continue;
      best = Math.min(best, distanceToPath(street.path, x, z) - street.width / 2);
    }
    return best;
  };

  let northEdge = NORTH_EDGE;
  const isFree = (candidate, { except = null, margin = 0.4, river = 30, own = null } = {}) => {
    for (const zone of zones) if (overlaps(candidate, zone, 0.15)) return false;
    for (const other of occupied) if (other !== own && overlaps(candidate, other, margin)) return false;
    const probes = [...corners(candidate), [candidate.x, candidate.z]];
    for (const [x, z] of probes) {
      if (streetGap(x, z, except) < 0.4) return false;
      if (riverDistance(x, z) < river) return false;
      if (Math.abs(x) > 150 || z > northEdge) return false;
    }
    return true;
  };

  const chooseVariant = (x, z, atMarket, roll = rng()) => {
    const centrality = 1 - smoothstep(35, 115, Math.hypot(x - MARKET.x, z - MARKET.z));
    if (atMarket) return roll < 0.5 ? 'buergerhaus' : roll < 0.8 ? 'fachwerkhaus' : 'traufenhaus';
    if (centrality > 0.6) return roll < 0.22 ? 'buergerhaus' : roll < 0.6 ? 'fachwerkhaus' : roll < 0.85 ? 'traufenhaus' : 'handwerkerhaus';
    if (centrality > 0.25) return roll < 0.3 ? 'fachwerkhaus' : roll < 0.5 ? 'traufenhaus' : roll < 0.78 ? 'handwerkerhaus' : roll < 0.93 ? 'kate' : 'scheune';
    return roll < 0.45 ? 'kate' : roll < 0.7 ? 'handwerkerhaus' : roll < 0.85 ? 'scheune' : 'fachwerkhaus';
  };

  /**
   * Bebaut eine Seite eines Linienzugs. side = +1 links, -1 rechts der Laufrichtung.
   * r: Zufallsquelle, list: Ziel (Häuser oder spätere Bauplätze), choose: Wahl der Hausart
   */
  const buildFrontage = (path, side, offset, street, atMarket = false, { r = rng, list = houses, choose = chooseVariant } = {}) => {
    const lengths = [0];
    for (let i = 1; i < path.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    }
    const total = lengths[lengths.length - 1];
    const at = (s) => {
      let i = 1;
      while (i < path.length - 1 && lengths[i] < s) i++;
      const t = (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      const [ax, az] = path[i - 1];
      const [bx, bz] = path[i];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / len, tz: (bz - az) / len };
    };

    let s = 1 + r() * 3;
    while (s < total - 3) {
      const probe = at(s);
      const name = choose(probe.x, probe.z, atMarket, r());
      const variant = VARIANTS[name];
      const widen = 0.93 + r() * 0.15;
      const front = variant.front * widen;
      const centrality = 1 - smoothstep(35, 115, Math.hypot(probe.x - MARKET.x, probe.z - MARKET.z));
      const gap = atMarket ? 0.2 + r() * 0.6 : 0.4 + r() * (1.5 + (1 - centrality) * 7);
      if (s + front > total) break;
      const p = at(s + front / 2);
      const nx = -p.tz * side;
      const nz = p.tx * side;
      const setback = atMarket ? 0.5 : 0.4 + r() * (0.6 + (1 - centrality) * 2.5);
      const distance = offset + setback + variant.depth / 2;
      const x = p.x + nx * distance;
      const z = p.z + nz * distance;
      const rotation = Math.atan2(-nx, -nz); // Vorderseite (+z im Modell) zur Straße
      const footprint = box(x, z, front, variant.depth, rotation);
      if (!isFree(footprint, { except: street })) {
        s += 2.5;
        continue;
      }
      occupied.push(footprint);
      const heightScale = 0.94 + r() * 0.14;
      list.push({
        variant: name, x, z, rotation, footprint, nx, nz, place: street ? street.at : 'am Markt',
        scale: [widen, heightScale, 1],
        color: PLASTER[Math.floor(r() * PLASTER.length)],
        lightsOn: 0.15 + r() * 0.65,
        bedtime: 21 + r() * 4.5,
      });
      s += front + gap;
    }
  };

  // Zuerst die Marktseiten (nur nach außen), dann die Straßen beidseitig
  const { x: mx, z: mz, w: mw, d: md } = MARKET;
  const edge = (a, b) => samplePath([a, b]);
  buildFrontage(edge([mx - mw / 2, mz - md / 2], [mx + mw / 2, mz - md / 2]), -1, 0, null, true);
  buildFrontage(edge([mx + mw / 2, mz - md / 2], [mx + mw / 2, mz + md / 2]), -1, 0, null, true);
  buildFrontage(edge([mx + mw / 2, mz + md / 2], [mx - mw / 2, mz + md / 2]), -1, 0, null, true);
  buildFrontage(edge([mx - mw / 2, mz + md / 2], [mx - mw / 2, mz - md / 2]), -1, 0, null, true);
  for (const street of streets) {
    for (const side of [1, -1]) buildFrontage(street.path, side, street.width / 2, street);
  }

  // Gärten hinter den Häusern, so tief wie Platz ist
  for (const house of houses) {
    const variant = VARIANTS[house.variant];
    const width = house.footprint.hw * 2 + 1.5;
    for (const depth of [13, 9, 6]) {
      const distance = variant.depth / 2 + 0.6 + depth / 2;
      const garden = box(house.x + house.nx * distance, house.z + house.nz * distance, width, depth, house.rotation);
      if (!isFree(garden, { margin: 0.2, river: 22, own: house.footprint })) continue;
      occupied.push(garden);
      gardens.push({ x: garden.x, z: garden.z, w: width, d: depth, rotation: house.rotation, footprint: garden });
      break;
    }
  }

  // Marktstände in zwei Reihen auf der Ostseite des Marktes
  const stalls = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 4; i++) {
      stalls.push({
        x: 4 + i * 5.2 + rng() * 0.6, z: -4.5 + row * 6.5 + rng() * 0.5,
        rotation: (row === 0 ? 0 : Math.PI) + (rng() - 0.5) * 0.12, color: pick(AWNINGS),
      });
    }
  }
  for (const stall of stalls) zones.push(box(stall.x, stall.z, 4, 3));
  zones.push(box(RATHAUS.x, RATHAUS.z, RATHAUS.w, RATHAUS.d), box(WELL.x, WELL.z, 4.5, 4.5));

  // Bewuchs
  const oaks = [];
  const pines = [];
  const bushes = [];
  const fruitTrees = [];
  const plant = (list, x, z, scale) => list.push([x, heightAt(x, z) - 0.1, z, rng() * Math.PI * 2, scale]);
  const clearOfBuildings = (x, z, radius) => {
    const spot = box(x, z, radius * 2, radius * 2);
    for (const other of occupied) if (!gardens.some((g) => g.footprint === other) && overlaps(spot, other, 0.3)) return false;
    return streetGap(x, z, null) > radius * 0.6;
  };

  // Gärten: Hecke am Zaun, Obstbaum, Beete
  const beds = [];
  for (const g of gardens) {
    const cos = Math.cos(g.rotation), sin = Math.sin(g.rotation);
    const local = (lx, lz) => [g.x + lx * cos + lz * sin, g.z - lx * sin + lz * cos];
    if (rng() < 0.75) {
      const [x, z] = local((rng() - 0.5) * (g.w - 4), (rng() - 0.5) * (g.d - 4));
      plant(fruitTrees, x, z, 0.42 + rng() * 0.2);
    }
    const hedge = Math.floor(rng() * 5);
    for (let i = 0; i < hedge; i++) {
      const along = rng() < 0.5;
      const [x, z] = along
        ? local((rng() - 0.5) * (g.w - 1.5), -(g.d / 2 - 0.9))
        : local((rng() < 0.5 ? -1 : 1) * (g.w / 2 - 0.9), (rng() - 0.5) * (g.d - 1.5));
      plant(bushes, x, z, 0.55 + rng() * 0.4);
    }
    if (g.d >= 9 && rng() < 0.8) {
      const rows = 2 + Math.floor(rng() * 2);
      for (let i = 0; i < rows; i++) {
        const [x, z] = local(-g.w / 2 + 1.6 + i * 1.7, g.d * 0.12);
        beds.push({ x, z, rotation: g.rotation, w: 1.1, d: g.d * 0.5, crop: Math.floor(rng() * 3) });
      }
    }
  }

  // Anger: Linden im lockeren Raster, Büsche am Rand
  for (let ix = 0; ix < 4; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      if (rng() < 0.2) continue;
      plant(oaks, ANGER.x - 14 + ix * 9.5 + (rng() - 0.5) * 3, ANGER.z - 11 + iz * 11 + (rng() - 0.5) * 3, 1.0 + rng() * 0.35);
    }
  }
  // Marktlinden
  plant(oaks, 21, 19, 1.05);
  plant(oaks, -22, 20, 0.95);
  plant(oaks, 22, -7, 0.9);

  // Stadtgrün in Lücken, Uferbäume, Wald in der Umgebung
  for (let i = 0; i < 5200; i++) {
    const x = (rng() * 2 - 1) * 430;
    const z = -360 + rng() * 660;
    const roll = rng();
    const kind = rng();
    const scale = 0.75 + rng() * 0.6;
    const river = riverDistance(x, z);
    if (river < 19) continue;
    const y = heightAt(x, z);
    if (y < 0.85) continue;
    const inTown = Math.abs(x) < 150 && z > -45 && z < 128;
    const beyondRiver = z < -85;
    if (inTown) {
      const centrality = 1 - smoothstep(35, 115, Math.hypot(x - MARKET.x, z - MARKET.z));
      const nearRiver = river < 34;
      if (roll > (nearRiver ? 0.3 : 0.1 + (1 - centrality) * 0.16)) continue;
      if (overlaps(box(x, z, 5, 5), marketBox, 1) || overlaps(box(x, z, 4, 4), zones[2])) continue;
      if (!clearOfBuildings(x, z, 3)) continue;
      if (occupied.some((o) => overlaps(box(x, z, 3, 3), o))) continue; // Gärten haben eigene Bepflanzung
      if (kind < 0.5) plant(oaks, x, z, scale * 0.9);
      else plant(bushes, x, z, 0.7 + rng() * 0.8);
      continue;
    }
    if (river < 27 || fieldAt(x, z) !== null) continue;
    const density = beyondRiver ? 0.8 : 0.1 + 0.85 * wilderness(x, z) + (river < 40 ? 0.25 : 0);
    if (roll > density) continue;
    (kind < (beyondRiver ? 0.7 : 0.45) ? pines : oaks).push([x, y - 0.1, z, rng() * Math.PI * 2, scale]);
    if (rng() < 0.25) plant(bushes, x + 3 + rng() * 4, z + rng() * 4, 0.8 + rng() * 0.9);
  }

  // Bauplätze, auf denen die Stadt später wächst: Lücken an den Gassen, mit eigenem
  // Zufall gesucht, damit die Häuser von Anfang an dieselben bleiben. Bäume auf
  // einem Bauplatz sind gerodet. Die inneren Plätze werden zuerst bebaut.
  const plotRng = mulberry32(seed * 31 + 7);
  const growthStreets = GROWTH_STREETS.map((def) => ({ ...def, path: samplePath(def.points) }));
  streets.push(...growthStreets);
  northEdge = PLOT_NORTH_EDGE;
  // Wer zuzieht, baut solide: mehr Fachwerk- und Traufenhäuser als am alten Stadtrand
  const plotVariant = (x, z, atMarket, roll) =>
    roll < 0.34 ? 'fachwerkhaus' : roll < 0.54 ? 'traufenhaus' : roll < 0.78 ? 'handwerkerhaus' : roll < 0.84 ? 'buergerhaus' : 'kate';
  const candidates = [];
  for (let pass = 0; pass < 2; pass++) {
    for (const street of streets) {
      for (const side of [1, -1]) {
        const before = candidates.length;
        buildFrontage(street.path, side, street.width / 2, street, false, { r: plotRng, list: candidates, choose: plotVariant });
        for (const plot of candidates.slice(before)) occupied.push(plot.footprint);
      }
    }
  }
  const plots = candidates
    .map((p) => ({ ...p, order: Math.hypot(p.x - MARKET.x, p.z - MARKET.z) * (0.8 + plotRng() * 0.4) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_PLOTS);
  const onPlot = ([x, , z]) => plots.some((p) => overlaps(box(x, z, 2.5, 2.5), p.footprint, 0.6))
    || growthStreets.some((street) => distanceToPath(street.path, x, z) < street.width / 2 + 2);
  for (const list of [oaks, bushes, fruitTrees, pines]) {
    const kept = list.filter((tree) => !onPlot(tree));
    list.length = 0;
    list.push(...kept);
  }

  // Aussehen je Haus: Spielart und Farben aus einem eigenen Zufall, dann der Schornstein
  const lookRng = mulberry32(seed * 17 + 3);
  const choose = (list) => list[Math.floor(lookRng() * list.length)];
  for (const house of [...houses, ...plots]) {
    const alternate = ALTERNATES[house.variant];
    const useAlternate = lookRng() < 0.45;
    house.model = useAlternate ? alternate.model : house.variant;
    house.roof = choose(house.variant === 'kate' || house.variant === 'scheune' || (house.variant === 'handwerkerhaus' && !useAlternate) ? THATCH : TILES);
    house.timber = choose(TIMBER);
    house.shutter = choose(SHUTTERS);
    house.boards = choose(BOARDS);
    const chimney = useAlternate ? alternate.chimney : VARIANTS[house.variant].chimney;
    const [widen, heightScale] = house.scale;
    house.chimney = chimney && (() => {
      const [cx, cy, cz] = chimney;
      const lx = cx * widen;
      const { x, z, rotation } = house;
      return [x + lx * Math.cos(rotation) + cz * Math.sin(rotation), TOWN_HEIGHT + cy * heightScale, z - lx * Math.sin(rotation) + cz * Math.cos(rotation)];
    })();
  }

  // Kähne am Steg und am Ufer
  const boats = [
    { x: JETTY.x - 2.6, z: JETTY.z - 5, rotation: 0.05 },
    { x: JETTY.x + 2.7, z: JETTY.z - 8.5, rotation: Math.PI - 0.08 },
    { x: JETTY.x - 2.5, z: JETTY.z - 11, rotation: 0.12 },
  ];

  // Lichter an Markt und Gassen
  const lanterns = [
    [-27, -11], [27, -11], [27, 23], [-27, 23], [WELL.x + 3, WELL.z], [-12, 14.5], [5, -30], [-61, 8], [61, 4], [-3, 50],
  ].map(([x, z]) => ({ x, z }));

  return {
    streets, houses, plots, workshops, gardens, beds, stalls, boats, lanterns,
    trees: { oaks, pines, bushes, fruitTrees },
    jetty: JETTY, market: MARKET, rathaus: RATHAUS, well: WELL,
  };
}
