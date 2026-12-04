// Wegenetz für Figuren: Knoten entlang der Gassen, ein Raster auf dem Markt,
// Türen der Häuser, Plätze an Ständen und Brunnen, Wege im Hof der Werkstatt.
// Reine Daten und A*-Suche – kein Three.js.

export interface Box { x: number; z: number; hw: number; hd: number; cos: number; sin: number }

export interface WorldInput {
  /** planned: Gasse des Neubauviertels, ihre Knoten stehen am Ende */
  streets: { width: number; path: number[][]; planned?: boolean }[];
  houses: { variant: string; x: number; z: number; rotation: number; footprint: Box }[];
  /** Bauplätze, auf denen die Stadt wächst */
  plots?: { variant: string; x: number; z: number; rotation: number; footprint: Box; place?: string }[];
  market: { x: number; z: number; w: number; d: number };
  rathaus: { x: number; z: number; w: number; d: number };
  well: { x: number; z: number };
  stalls: { x: number; z: number; rotation: number }[];
  workshops: { kind: string; x: number; z: number; rotation: number }[];
}

export const STREET = 0;
export const MARKET = 1;
export const DOOR = 2;
export const SPOT = 3;
type NodeKind = number;

/**
 * Arbeitsplätze und Wege der Tischlerei in Modellkoordinaten (Vorderseite +z).
 * Links neben dem Haus liegen der Seitenhof und dahinter die Werkhalle (ab
 * Stufe II), hinter dem Haus der Hinterhof. Die Knoten f_* stehen vor der
 * jeweiligen Ausstattung (siehe workshop.ts).
 */
const YARD = {
  nodes: {
    tor: [1.08, 6.9], hof: [1.08, 3.7], schauer: [3.0, 3.7], gang: [3.0, -3.3],
    vorTisch: [-0.05, 6.9], vorTuer: [-2.6, 6.9], vorBock: [-4.45, 6.9],
    tuer: [-2.6, 3.7], karren: [-0.3, 7.5],
    hobelbank: [3.1, 0.7], saegebock: [-4.45, 6.2], tisch: [-0.05, 5.65], stapel: [3.75, -3.3],
    // Seitenhof und Werkhalle
    linksVorn: [-10.2, 6.9], linksHof: [-10.2, 2.6], eckeLinks: [-6.5, 4.3], gangLinks: [-6.6, 0.5],
    hallenTor: [-10.2, -1.6], halle1: [-11.5, -4.4], halle2: [-8.9, -4.4],
    f_spannsaege: [-10.9, 4.6], f_schnitzbank: [-9.2, 4.7], f_holzschuppen: [-10.9, 0.6], f_bildschnitzerei: [-9.4, 0.6],
    f_drechselbank: [-11.5, -6.3], f_intarsientisch: [-8.9, -6.3],
    // Hinterhof
    hintenLinks: [-6.6, -6.7], f_leimkueche: [-4.3, -6.7], f_trockenboden: [-0.6, -6.7], f_saegegrube: [3.6, -6.6],
  } as Record<string, [number, number]>,
  /** Blickrichtung am Arbeitsplatz, als Drehung um die Hochachse im Modell */
  face: {
    hobelbank: Math.PI / 2, stapel: Math.PI / 2, saegebock: Math.PI, tisch: Math.PI, halle1: Math.PI, halle2: Math.PI,
    f_spannsaege: -Math.PI / 2, f_holzschuppen: -Math.PI / 2, f_schnitzbank: Math.PI / 2, f_bildschnitzerei: Math.PI / 2,
    f_drechselbank: Math.PI, f_intarsientisch: Math.PI, f_leimkueche: Math.PI, f_trockenboden: Math.PI, f_saegegrube: Math.PI,
    hallenTor: Math.PI, linksHof: -Math.PI / 2, eckeLinks: Math.PI, vorTisch: Math.PI,
  } as Record<string, number>,
  links: [
    ['tor', 'hof'], ['hof', 'schauer'], ['schauer', 'hobelbank'], ['hobelbank', 'gang'], ['gang', 'stapel'],
    ['tor', 'vorTisch'], ['vorTisch', 'tisch'], ['vorTisch', 'vorTuer'], ['vorTuer', 'tuer'],
    ['vorTuer', 'vorBock'], ['vorBock', 'saegebock'], ['karren', 'vorTisch'], ['karren', 'tor'], ['karren', 'vorTuer'],
    ['vorBock', 'eckeLinks'], ['eckeLinks', 'linksHof'], ['eckeLinks', 'gangLinks'],
    ['linksVorn', 'linksHof'], ['linksHof', 'f_spannsaege'], ['linksHof', 'f_schnitzbank'],
    ['linksHof', 'f_holzschuppen'], ['linksHof', 'f_bildschnitzerei'], ['linksHof', 'hallenTor'], ['gangLinks', 'hallenTor'],
    ['hallenTor', 'halle1'], ['hallenTor', 'halle2'], ['halle1', 'f_drechselbank'], ['halle2', 'f_intarsientisch'],
    ['gangLinks', 'hintenLinks'], ['hintenLinks', 'f_leimkueche'], ['f_leimkueche', 'f_trockenboden'], ['f_trockenboden', 'f_saegegrube'],
  ],
  street: ['tor', 'vorTuer', 'vorBock', 'karren', 'linksVorn'],
};
/** Reihenfolge, in der neue Leute ihre Arbeitsplätze bekommen: zwei in Stufe I, zwei in der Halle, zwei in Stufe III */
export const SLOTS = ['hobelbank', 'saegebock', 'halle1', 'halle2', 'tisch', 'stapel'] as const;

function contains(b: Box, x: number, z: number, margin: number): boolean {
  const dx = x - b.x;
  const dz = z - b.z;
  return Math.abs(dx * b.cos - dz * b.sin) <= b.hw + margin && Math.abs(dx * b.sin + dz * b.cos) <= b.hd + margin;
}

function box(x: number, z: number, w: number, d: number, rotation = 0): Box {
  return { x, z, hw: w / 2, hd: d / 2, cos: Math.cos(rotation), sin: Math.sin(rotation) };
}

export class Nav {
  x: number[] = [];
  z: number[] = [];
  /** halbe nutzbare Breite: so weit weichen Figuren von der Mittellinie nach rechts aus */
  width: number[] = [];
  /** Blickrichtung beim Stehen, NaN = beliebig */
  face: number[] = [];
  kind: NodeKind[] = [];
  links: number[][] = [];

  doors: number[] = [];
  /** Türen der Häuser auf den Bauplätzen, in derselben Reihenfolge wie world.plots */
  plotDoors: number[] = [];
  /** je Bauplatz zwei Arbeitsplätze der Zimmerleute vor der Baustelle */
  plotSpots: number[][] = [];
  /** Zahl der Knoten ohne Neubauviertel – so viele kannten Spielstände der Fassung 5 */
  baseCount = 0;
  marketNodes: number[] = [];
  /** Marktknoten, an denen Bürger stehen bleiben – der Halteplatz des Karrens bleibt frei */
  strollNodes: number[] = [];
  stallFront: number[] = [];
  stallBack: number[] = [];
  wellSpots: number[] = [];
  cartMarket = -1;
  yard: Record<string, number> = {};

  constructor(world: WorldInput) {
    const obstacles = [
      box(world.rathaus.x, world.rathaus.z, world.rathaus.w, world.rathaus.d),
      box(world.well.x, world.well.z, 3, 3),
      ...world.stalls.map((s) => box(s.x, s.z, 3.6, 2.6, s.rotation)),
    ];
    const blocked = (x: number, z: number, margin: number) => obstacles.some((o) => contains(o, x, z, margin));
    const clear = (a: number, bx: number, bz: number) => {
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        if (blocked(this.x[a] + (bx - this.x[a]) * t, this.z[a] + (bz - this.z[a]) * t, 0.35)) return false;
      }
      return true;
    };

    // Gassen: jeder zweite Punkt des Linienzugs (rund 3 m Abstand)
    const streetOf: number[] = [];
    const layStreet = (street: WorldInput['streets'][number], s: number) => {
      let previous = -1;
      street.path.forEach(([x, z], i) => {
        if (i % 2 === 1 && i !== street.path.length - 1) return;
        const node = this.add(x, z, Math.max(0.4, street.width / 2 - 1.1), STREET);
        streetOf[node] = s;
        if (previous >= 0) this.link(previous, node);
        previous = node;
      });
    };
    world.streets.forEach((street, s) => {
      if (!street.planned) layStreet(street, s);
    });
    const streetCount = this.x.length;
    for (let a = 0; a < streetCount; a++) {
      for (let b = a + 1; b < streetCount; b++) {
        if (streetOf[a] !== streetOf[b] && this.distance(a, b) < 3.4) this.link(a, b);
      }
    }

    // Markt: Raster mit 4 m Abstand, ohne Rathaus, Brunnen und Stände
    const { x: mx, z: mz, w: mw, d: md } = world.market;
    const grid = new Map<string, number>();
    const cols = Math.floor((mw - 4) / 4);
    const rows = Math.floor((md - 4) / 4);
    for (let ix = 0; ix <= cols; ix++) {
      for (let iz = 0; iz <= rows; iz++) {
        const x = mx - cols * 2 + ix * 4;
        const z = mz - rows * 2 + iz * 4;
        if (blocked(x, z, 0.6)) continue;
        const node = this.add(x, z, 1, MARKET);
        grid.set(`${ix},${iz}`, node);
        this.marketNodes.push(node);
        for (const [dx, dz] of [[-1, 0], [0, -1], [-1, -1], [-1, 1]]) {
          const other = grid.get(`${ix + dx},${iz + dz}`);
          if (other !== undefined && clear(other, x, z)) this.link(other, node);
        }
      }
    }
    for (let a = 0; a < streetCount; a++) {
      for (const b of this.marketNodes) if (this.distance(a, b) < 4.6) this.link(a, b);
    }

    const nearest = (x: number, z: number, candidates: number[], count = 1, needClear = false): number[] => {
      const sorted = candidates
        .map((n) => [n, Math.hypot(this.x[n] - x, this.z[n] - z)] as const)
        .filter(([n]) => !needClear || clear(n, x, z))
        .sort((p, q) => p[1] - q[1]);
      return sorted.slice(0, count).map(([n]) => n);
    };
    const walkways = [...Array(streetCount).keys(), ...this.marketNodes];
    const streetNodes = [...Array(streetCount).keys()];

    // Stände: Händler hinter dem Tisch, zwei Kundenplätze davor
    for (const stall of world.stalls) {
      const cos = Math.cos(stall.rotation);
      const sin = Math.sin(stall.rotation);
      const at = (lx: number, lz: number): [number, number] => [stall.x + lx * cos + lz * sin, stall.z - lx * sin + lz * cos];
      const behind = this.add(...at(0, -2.4), 0, SPOT);
      for (const n of nearest(this.x[behind], this.z[behind], this.marketNodes, 2, true)) this.link(behind, n);
      const back = this.add(...at(-0.3, -0.95), 0, SPOT, stall.rotation);
      this.link(back, behind);
      this.stallBack.push(back);
      for (const lx of [-0.8, 0.8]) {
        const front = this.add(...at(lx, 2.0), 0, SPOT, stall.rotation + Math.PI);
        for (const n of nearest(this.x[front], this.z[front], this.marketNodes, 2, true)) this.link(front, n);
        this.stallFront.push(front);
      }
    }

    // Brunnen: vier Plätze ringsum
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const x = world.well.x + Math.sin(angle) * 2.5;
      const z = world.well.z + Math.cos(angle) * 2.5;
      const spot = this.add(x, z, 0, SPOT, angle + Math.PI);
      for (const n of nearest(x, z, this.marketNodes, 2, true)) this.link(spot, n);
      this.wellSpots.push(spot);
    }

    // Halteplatz des Karrens am Ostende der Standgasse
    this.cartMarket = this.add(mx + mw / 2 - 3.5, mz - 7.5, 0, SPOT);
    for (const n of nearest(this.x[this.cartMarket], this.z[this.cartMarket], this.marketNodes, 2, true)) this.link(this.cartMarket, n);
    this.strollNodes = this.marketNodes.filter((n) => this.distance(n, this.cartMarket) > 5);

    // Haustüren
    for (const house of world.houses) {
      const reach = house.footprint.hd + 0.8;
      const x = house.x + Math.sin(house.rotation) * reach;
      const z = house.z + Math.cos(house.rotation) * reach;
      const door = this.add(x, z, 0, DOOR, house.rotation);
      this.link(door, nearest(x, z, walkways)[0]);
      this.doors.push(door);
    }

    // Hof der Tischlerei
    const workshop = world.workshops.find((w) => w.kind === 'tischlerei');
    if (workshop) {
      const cos = Math.cos(workshop.rotation);
      const sin = Math.sin(workshop.rotation);
      for (const [name, [lx, lz]] of Object.entries(YARD.nodes)) {
        const face = name in YARD.face ? YARD.face[name] + workshop.rotation : NaN;
        this.yard[name] = this.add(
          workshop.x + lx * cos + lz * sin, workshop.z - lx * sin + lz * cos, 0,
          name === 'tuer' ? DOOR : SPOT, face,
        );
      }
      for (const [a, b] of YARD.links) this.link(this.yard[a], this.yard[b]);
      for (const name of YARD.street) {
        const node = this.yard[name];
        this.link(node, nearest(this.x[node], this.z[node], streetNodes)[0]);
      }
    }

    // Neubauviertel zuletzt: So behalten alle übrigen Knoten ihre Nummer, und
    // Spielstände aus der Zeit davor passen weiter (sie kennen nur die Knoten bis hier).
    const plannedStart = this.x.length;
    this.baseCount = plannedStart;
    world.streets.forEach((street, s) => {
      if (street.planned) layStreet(street, s);
    });
    for (let a = plannedStart; a < this.x.length; a++) {
      for (let b = 0; b < this.x.length; b++) {
        const candidate = b < plannedStart ? b < streetCount : b > a;
        if (candidate && streetOf[a] !== streetOf[b] && this.distance(a, b) < 3.4) this.link(a, b);
      }
    }
    const allStreets = [...walkways, ...Array.from({ length: this.x.length - plannedStart }, (_, i) => plannedStart + i)];
    for (const plot of world.plots ?? []) {
      const reach = plot.footprint.hd + 0.8;
      const x = plot.x + Math.sin(plot.rotation) * reach;
      const z = plot.z + Math.cos(plot.rotation) * reach;
      const door = this.add(x, z, 0, DOOR, plot.rotation);
      const street = nearest(x, z, allStreets)[0];
      this.link(door, street);
      this.plotDoors.push(door);
      const cos = Math.cos(plot.rotation);
      const sin = Math.sin(plot.rotation);
      const spots = [-0.45, 0.45].map((side) => {
        const lx = side * plot.footprint.hw;
        const lz = plot.footprint.hd + 1.7;
        const spot = this.add(plot.x + lx * cos + lz * sin, plot.z - lx * sin + lz * cos, 0, SPOT, plot.rotation + Math.PI);
        this.link(spot, door);
        this.link(spot, street);
        return spot;
      });
      this.plotSpots.push(spots);
    }
  }

  private add(x: number, z: number, width: number, kind: NodeKind, face = NaN): number {
    this.x.push(x);
    this.z.push(z);
    this.width.push(width);
    this.kind.push(kind);
    this.face.push(face);
    this.links.push([]);
    return this.x.length - 1;
  }

  private link(a: number, b: number): void {
    if (a === b || this.links[a].includes(b)) return;
    this.links[a].push(b);
    this.links[b].push(a);
  }

  distance(a: number, b: number): number {
    return Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]);
  }

  /** Kürzeste Knotenfolge von from nach to (A*), null wenn es keinen Weg gibt. */
  route(from: number, to: number): number[] | null {
    if (from === to) return [from];
    const count = this.x.length;
    const cost = new Float64Array(count).fill(Infinity);
    const previous = new Int32Array(count).fill(-1);
    const done = new Uint8Array(count);
    const heap: number[] = [];
    const rank: number[] = [];
    const push = (node: number, priority: number) => {
      let i = heap.length;
      heap.push(node);
      rank.push(priority);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (rank[parent] <= priority) break;
        heap[i] = heap[parent];
        rank[i] = rank[parent];
        i = parent;
      }
      heap[i] = node;
      rank[i] = priority;
    };
    const pop = (): number => {
      const top = heap[0];
      const node = heap.pop()!;
      const priority = rank.pop()!;
      const size = heap.length;
      if (size > 0) {
        let i = 0;
        for (;;) {
          let child = 2 * i + 1;
          if (child >= size) break;
          if (child + 1 < size && rank[child + 1] < rank[child]) child++;
          if (rank[child] >= priority) break;
          heap[i] = heap[child];
          rank[i] = rank[child];
          i = child;
        }
        heap[i] = node;
        rank[i] = priority;
      }
      return top;
    };

    cost[from] = 0;
    push(from, this.distance(from, to));
    while (heap.length > 0) {
      const node = pop();
      if (node === to) break;
      if (done[node]) continue;
      done[node] = 1;
      for (const next of this.links[node]) {
        // Türen und Plätze sind Ziele, keine Abkürzungen
        if (next !== to && this.kind[next] === DOOR) continue;
        const g = cost[node] + this.distance(node, next);
        if (g < cost[next]) {
          cost[next] = g;
          previous[next] = node;
          push(next, g + this.distance(next, to));
        }
      }
    }
    if (previous[to] < 0) return null;
    const nodes = [to];
    while (nodes[0] !== from) nodes.unshift(previous[nodes[0]]);
    return nodes;
  }

  /**
   * Linienzug [x0, z0, x1, z1, …] für eine Knotenfolge. Auf Gassen und Markt hält
   * sich die Figur um lane × Breite rechts der Mitte; der erste Knoten entfällt,
   * weil die Figur dort schon steht (Start ist ihre tatsächliche Position).
   */
  polyline(nodes: number[], lane: number, startX: number, startZ: number): number[] {
    const points = [startX, startZ];
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const c = nodes[Math.min(nodes.length - 1, i + 1)];
      const dx = this.x[c] - this.x[a];
      const dz = this.z[c] - this.z[a];
      const length = Math.hypot(dx, dz) || 1;
      const offset = this.width[b] * lane;
      points.push(this.x[b] - (dz / length) * offset, this.z[b] + (dx / length) * offset);
    }
    return points;
  }
}
