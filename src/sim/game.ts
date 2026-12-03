// Spielzustand und Zeitschritt. Rechnet in festen Schritten von zehn
// Spielsekunden, kennt kein Three.js und keinen Browser und ist mit festem
// Startwert reproduzierbar. Der Zustand ist reines JSON (Spielstand).
import {
  GOOD, GOODS, RECIPE, emptyStock, weightOf,
  type Amounts, type GoodId, type RecipeId, type Stock,
} from './goods.ts';
import * as market from './market.ts';
import { DOOR, MARKET, Nav, SLOTS, type WorldInput } from './nav.ts';

export const TICKS_PER_HOUR = 360;
export const TICKS_PER_DAY = 24 * TICKS_PER_HOUR;
/** Schrittweite der Figuren: 60 m je Spielstunde */
const WALK = 60 / TICKS_PER_HOUR;
export const WORK_SHIFTS = [[6, 12], [13, 18]];
export const MARKET_OPEN = 6;
export const MARKET_CLOSE = 19;
/** Nach dieser Stunde bricht der Karren nicht mehr auf – der Markt wäre zu, bis er ankommt. */
export const LAST_DEPARTURE = 17;
export const STORAGE_CAPACITY = 240;
export const CART_CAPACITY = 40;
export const MAX_CRAFTSMEN = 4;
export const HIRE = {
  geselle: { label: 'Geselle', wage: 14, skill: 1, fee: 40 },
  lehrling: { label: 'Lehrling', wage: 6, skill: 0.6, fee: 10 },
} as const;
const KNECHT_WAGE = 8;
/** Abstand zwischen Knecht (an der Deichsel) und Achse des Karrens */
export const CART_HITCH = 1.9;
const LOAD_TICKS = TICKS_PER_HOUR / 3;
const TRADE_TICKS = TICKS_PER_HOUR / 2;
const SAVE_VERSION = 1;

const MEN = ['Hinrich', 'Tile', 'Clawes', 'Mertin', 'Jacob', 'Bartold', 'Kersten', 'Wilke', 'Arnd', 'Heyne', 'Lorenz', 'Peter'];

export type Role = 'buerger' | 'haendler' | 'geselle' | 'lehrling' | 'knecht';
export type Activity = 'steht' | 'geht' | 'arbeitet';

export interface Job { order: number; recipe: RecipeId; progress: number; need: number }

export interface Agent {
  id: number;
  role: Role;
  name: string;
  female: boolean;
  /** Zufallswert, aus dem die Darstellung Kleidung und Haar ableitet */
  look: number;
  x: number; z: number;
  /** Position im vorigen Schritt, für weiche Bewegung zwischen zwei Schritten */
  px: number; pz: number;
  heading: number;
  /** im Haus, also unsichtbar */
  inside: boolean;
  act: Activity;
  /** Wegknoten, an dem die Figur steht oder zu dem sie unterwegs ist */
  node: number;
  route: number[] | null;
  step: number;
  /** Schritt, bis zu dem die Figur bleibt, wo sie ist */
  until: number;
  home: number;
  wake: number;
  bed: number;
  lane: number;
  stall: number;
  wage: number;
  skill: number;
  slot: number;
  job: Job | null;
}

export interface Order { id: number; recipe: RecipeId; /** 0 = Dauerauftrag */ total: number; done: number }

export type TripPhase = 'wartet' | 'laden' | 'hin' | 'handel' | 'zurueck' | 'abladen';
export interface Trip { phase: TripPhase; until: number; cargo: Stock; buy: Amounts }
export interface TripOrder { sell: Amounts; buy: Amounts; daily?: boolean }

export type Tone = 'gut' | 'schlecht' | 'neutral';
export interface LogEntry { tick: number; text: string; tone: Tone }

export interface GameState {
  version: number;
  /** Zahl der Wegknoten – ändert sich der Stadtplan, passt der Spielstand nicht mehr */
  nodes: number;
  tick: number;
  seed: number;
  nextId: number;
  money: number;
  storage: Stock;
  market: Stock;
  orders: Order[];
  agents: Agent[];
  cart: { heading: number; attached: boolean; loaded: boolean };
  trip: Trip | null;
  daily: { sell: Amounts; buy: Amounts } | null;
  /** Einnahmen und Ausgaben seit der letzten Tagesbilanz */
  balance: { income: number; expenses: number };
  /** zuletzt gemeldeter Grund, aus dem die Werkstatt stillsteht */
  stalled?: string | null;
  log: LogEntry[];
}

const MONTHS: [string, number][] = [
  ['Mai', 31], ['Juni', 30], ['Juli', 31], ['August', 31], ['September', 30], ['Oktober', 31],
  ['November', 30], ['Dezember', 31], ['Januar', 31], ['Februar', 28], ['März', 31], ['April', 30],
];

/** Kalendertag zum Zähler; Tag 0 ist der 1. Mai 1400. */
export function dateOf(day: number): string {
  let year = 1400;
  for (let m = 0; ; m = (m + 1) % 12) {
    const [name, length] = MONTHS[m];
    if (name === 'Januar') year++;
    if (day < length) return `${day + 1}. ${name} ${year}`;
    day -= length;
  }
}

export function clockOf(tick: number): string {
  const minutes = Math.floor(((tick % TICKS_PER_DAY) / TICKS_PER_HOUR) * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function isWorkTime(hours: number): boolean {
  return WORK_SHIFTS.some(([from, to]) => hours >= from && hours < to);
}

function pieces(amounts: Amounts): string {
  const parts = GOODS.filter((g) => (amounts[g.id] ?? 0) > 0).map((g) => `${amounts[g.id]} ${g.name}`);
  return parts.join(', ');
}

function whole(amounts: Amounts): Amounts {
  const out: Amounts = {};
  for (const good of GOODS) {
    const n = Math.floor(amounts[good.id] ?? 0);
    if (n > 0) out[good.id] = n;
  }
  return out;
}

/** Was einem Auftrag im Weg steht. */
type Obstacle = 'vergeben' | 'meister' | 'material' | 'lager';

export interface WorkshopStatus {
  craftsmen: number;
  /** Gesellen und Lehrlinge mit einem Stück in Arbeit */
  working: number;
  /** Grund, aus dem niemand arbeiten kann; null, solange die Werkstatt läuft */
  problem: { short: string; text: string } | null;
}

/** Fahrweg einer Fuhre als Linienzug [x0, z0, x1, z1, …]. */
export interface TripRoute {
  points: number[];
  /** true: Der Karren rollt gerade auf diesem Weg; false: geplanter nächster Abschnitt */
  moving: boolean;
  /** bereits zurückgelegte Strecke in Metern */
  traveled: number;
  length: number;
}

function lengthOf(points: number[], from = 0): number {
  let sum = 0;
  for (let i = Math.max(from, 0) * 2 + 2; i < points.length; i += 2) {
    sum += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  }
  return sum;
}

export class Game {
  readonly nav: Nav;
  state: GameState;
  /** geplante Wege zwischen Werkstatt und Markt, je Richtung einmal berechnet */
  private legs = new Map<string, number[]>();

  private constructor(private world: WorldInput, state: GameState | null, seed: number) {
    this.nav = new Nav(world);
    this.state = state ?? {
      version: SAVE_VERSION,
      nodes: this.nav.x.length,
      tick: 4 * TICKS_PER_HOUR,
      seed,
      nextId: 1,
      money: 300,
      storage: { ...emptyStock(), kiefernholz: 6, bretter: 8 },
      market: market.initialMarket(),
      orders: [],
      agents: [],
      cart: { heading: -Math.PI / 2, attached: false, loaded: false },
      trip: null,
      daily: null,
      balance: { income: 0, expenses: 0 },
      log: [],
    };
  }

  /** Neues Spiel: Die Stadt erwacht, um sechs Uhr beginnt der erste Arbeitstag. */
  static create(world: WorldInput, seed = 1400): Game {
    const game = new Game(world, null, seed);
    game.populate();
    game.addOrder('schemel', 0);
    game.addOrder('bretter', 0);
    while (game.state.tick < 6 * TICKS_PER_HOUR) game.tick();
    game.log('Du übernimmst die Tischlerei an der Langen Gasse. Geselle, Lehrling und Knecht stehen bereit.', 'neutral');
    return game;
  }

  /** Lädt einen Spielstand; null, wenn er nicht zu dieser Fassung passt. */
  static load(world: WorldInput, json: string): Game | null {
    try {
      const state = JSON.parse(json) as GameState;
      const game = new Game(world, state, 0);
      if (state.version !== SAVE_VERSION || state.nodes !== game.nav.x.length || !Array.isArray(state.agents)) return null;
      return game;
    } catch {
      return null;
    }
  }

  serialize(): string {
    return JSON.stringify(this.state);
  }

  get hours(): number {
    return (this.state.tick % TICKS_PER_DAY) / TICKS_PER_HOUR;
  }

  get day(): number {
    return Math.floor(this.state.tick / TICKS_PER_DAY);
  }

  get marketOpen(): boolean {
    return this.hours >= MARKET_OPEN && this.hours < MARKET_CLOSE;
  }

  get storageWeight(): number {
    return weightOf(this.state.storage);
  }

  get craftsmen(): Agent[] {
    return this.state.agents.filter((a) => a.role === 'geselle' || a.role === 'lehrling');
  }

  get staff(): Agent[] {
    return this.state.agents.filter((a) => a.role !== 'buerger' && a.role !== 'haendler');
  }

  get wages(): number {
    return this.staff.reduce((sum, a) => sum + a.wage, 0);
  }

  get carter(): Agent | undefined {
    return this.state.agents.find((a) => a.role === 'knecht');
  }

  /** Punkt, an dem der Karren hängt: der Knecht, sonst der Stellplatz vor der Werkstatt. */
  get cartPivot(): { x: number; z: number; px: number; pz: number } {
    const carter = this.carter;
    if (this.state.cart.attached && carter) return carter;
    const spot = this.nav.yard.karren;
    return { x: this.nav.x[spot], z: this.nav.z[spot], px: this.nav.x[spot], pz: this.nav.z[spot] };
  }

  // ------------------------------------------------------------ Befehle

  addOrder(recipe: RecipeId, total: number): void {
    this.state.orders.push({ id: this.state.nextId++, recipe, total: Math.max(0, Math.floor(total)), done: 0 });
  }

  /** Ändert die Stückzahl; total 0 macht daraus einen Dauerauftrag. */
  setOrderTotal(id: number, total: number): void {
    const order = this.state.orders.find((o) => o.id === id);
    if (!order) return;
    order.total = total <= 0 ? 0 : Math.max(Math.floor(total), order.done + 1);
  }

  removeOrder(id: number): void {
    this.state.orders = this.state.orders.filter((o) => o.id !== id);
  }

  /** Schiebt einen Auftrag im Auftragsbuch nach oben (-1) oder unten (+1). */
  moveOrder(id: number, direction: -1 | 1): void {
    const { orders } = this.state;
    const i = orders.findIndex((o) => o.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= orders.length) return;
    [orders[i], orders[j]] = [orders[j], orders[i]];
  }

  /** Stellt jemanden ein. Liefert eine Fehlermeldung oder null. */
  hire(role: 'geselle' | 'lehrling'): string | null {
    const s = this.state;
    const terms = HIRE[role];
    const taken = this.craftsmen.map((a) => a.slot);
    if (taken.length >= MAX_CRAFTSMEN) return 'In der Werkstatt ist kein Arbeitsplatz mehr frei.';
    if (s.money < terms.fee) return `Das Handgeld von ${terms.fee} Groschen fehlt.`;
    this.spend(terms.fee);
    const used = new Set(this.staff.map((a) => a.name));
    const name = MEN.find((n) => !used.has(n)) ?? `Gesell ${s.nextId}`;
    const slot = [0, 1, 2, 3].find((i) => !taken.includes(i))!;
    this.addAgent({ role, name, home: this.nav.yard.tuer, wage: terms.wage, skill: terms.skill, slot });
    this.log(`${name} tritt als ${terms.label} in deine Dienste.`, 'gut');
    return null;
  }

  dismiss(id: number): void {
    const s = this.state;
    const agent = s.agents.find((a) => a.id === id);
    if (!agent || (agent.role !== 'geselle' && agent.role !== 'lehrling')) return;
    if (agent.job) {
      for (const [good, n] of Object.entries(RECIPE[agent.job.recipe].inputs)) s.storage[good as GoodId] += n;
    }
    s.agents = s.agents.filter((a) => a !== agent);
    this.log(`${agent.name} verlässt die Werkstatt.`, 'neutral');
  }

  /** Schickt den Karren zum Markt. Liefert eine Fehlermeldung oder null. */
  dispatch(order: TripOrder): string | null {
    const s = this.state;
    if (s.trip) return 'Der Karren ist schon unterwegs.';
    const sell = whole(order.sell);
    const buy = whole(order.buy);
    if (weightOf(sell) === 0 && weightOf(buy) === 0) return 'Der Karren hat nichts zu tun.';
    for (const good of GOODS) {
      if ((sell[good.id] ?? 0) > s.storage[good.id]) return `Im Lager liegt nicht genug: ${good.name}.`;
    }
    if (weightOf(sell) > CART_CAPACITY) return 'Die Fuhre zum Markt ist zu schwer für den Karren.';
    if (weightOf(buy) > CART_CAPACITY) return 'Der Einkauf ist zu schwer für den Karren.';
    const cargo = emptyStock();
    for (const good of GOODS) {
      cargo[good.id] = sell[good.id] ?? 0;
      s.storage[good.id] -= cargo[good.id];
    }
    s.trip = { phase: 'wartet', until: 0, cargo, buy };
    if (order.daily) s.daily = { sell, buy };
    return null;
  }

  cancelDaily(): void {
    this.state.daily = null;
  }

  // ------------------------------------------------------------ Auskunft

  workerStatus(agent: Agent): string {
    if (agent.role === 'knecht') return this.tripStatus();
    const hours = this.hours;
    if (agent.job && agent.act === 'arbeitet') return `fertigt: ${RECIPE[agent.job.recipe].name}`;
    if (!isWorkTime(hours)) return hours >= 12 && hours < 13 ? 'Mittagsruhe' : 'Feierabend';
    if (agent.job) return 'geht an die Arbeit';
    const obstacles = this.state.orders.map((order) => this.obstacle(order, agent));
    if (obstacles.length === 0) return 'ohne Auftrag';
    if (obstacles.includes('material')) return 'wartet auf Material';
    if (obstacles.includes('lager')) return 'wartet auf Lagerplatz';
    return obstacles.includes('meister') ? 'kann diese Stücke nicht fertigen' : 'ohne Auftrag';
  }

  /** Läuft die Werkstatt? Wenn nicht: woran es liegt. Gilt unabhängig von der Tageszeit. */
  workshopStatus(): WorkshopStatus {
    const s = this.state;
    const craftsmen = this.craftsmen;
    const working = craftsmen.filter((a) => a.job).length;
    const status = (short: string, text: string): WorkshopStatus => ({ craftsmen: craftsmen.length, working, problem: { short, text } });
    if (craftsmen.length === 0) return status('kein Gesinde', 'Niemand steht an der Werkbank.');
    if (working > 0) return { craftsmen: craftsmen.length, working, problem: null };
    if (s.orders.length === 0) return status('keine Aufträge', 'Das Auftragsbuch ist leer.');

    const found = new Set<Obstacle>();
    const missing = new Set<GoodId>();
    for (const agent of craftsmen) {
      for (const order of s.orders) {
        const obstacle = this.obstacle(order, agent);
        if (!obstacle) return { craftsmen: craftsmen.length, working, problem: null };
        found.add(obstacle);
        if (obstacle !== 'material') continue;
        for (const [good, n] of Object.entries(RECIPE[order.recipe].inputs) as [GoodId, number][]) {
          if (s.storage[good] < n) missing.add(good);
        }
      }
    }
    if (found.has('material')) {
      return status('Material fehlt', `Es fehlt Material: ${GOODS.filter((g) => missing.has(g.id)).map((g) => g.name).join(', ')}.`);
    }
    if (found.has('lager')) return status('Lager voll', 'Das Lager ist voll.');
    return status('Geselle fehlt', 'Für diese Stücke braucht es einen Gesellen.');
  }

  tripStatus(): string {
    const trip = this.state.trip;
    if (!trip) return isWorkTime(this.hours) || (this.hours >= 12 && this.hours < 13) ? 'wartet auf einen Befehl' : 'Feierabend';
    switch (trip.phase) {
      case 'wartet': return this.hours >= MARKET_OPEN && this.hours < LAST_DEPARTURE ? 'macht sich bereit' : 'bricht am Morgen auf';
      case 'laden': return 'belädt den Karren';
      case 'hin': return 'fährt zum Markt';
      case 'handel': return this.marketOpen ? 'handelt am Markt' : 'wartet, bis der Markt öffnet';
      case 'zurueck': return 'fährt heim';
      case 'abladen': return 'lädt ab';
    }
  }

  /**
   * Fahrweg der laufenden Fuhre für Karte und Übersicht: unterwegs der Weg, auf
   * dem der Karren rollt, sonst der nächste Abschnitt (vor der Abfahrt zum
   * Markt, während des Handels heimwärts). null, wenn keine Fuhre läuft.
   */
  tripRoute(): TripRoute | null {
    const trip = this.state.trip;
    const carter = this.carter;
    if (!trip || !carter) return null;
    if (carter.route && (trip.phase === 'hin' || trip.phase === 'zurueck')) {
      const points = carter.route;
      const length = lengthOf(points);
      const next = Math.min(carter.step, points.length / 2 - 1);
      const remaining = Math.hypot(points[next * 2] - carter.x, points[next * 2 + 1] - carter.z) + lengthOf(points, next);
      return { points, moving: true, traveled: Math.max(0, length - remaining), length };
    }
    const direction = trip.phase === 'wartet' || trip.phase === 'laden' ? 'hin' : trip.phase === 'handel' ? 'zurueck' : null;
    if (!direction) return null;
    let points = this.legs.get(direction);
    if (!points) {
      const { nav } = this;
      const [from, to] = direction === 'hin' ? [nav.yard.karren, nav.cartMarket] : [nav.cartMarket, nav.yard.karren];
      const nodes = nav.route(from, to);
      points = nodes ? nav.polyline(nodes, carter.lane, nav.x[from], nav.z[from]) : [];
      this.legs.set(direction, points);
    }
    return points.length >= 4 ? { points, moving: false, traveled: 0, length: lengthOf(points) } : null;
  }

  /** Fortschritt der laufenden Fuhre von 0 (Befehl) bis 1 (abgeladen). */
  tripProgress(): number {
    const trip = this.state.trip;
    if (!trip) return 0;
    const timed = (span: number) => Math.min(1, Math.max(0, 1 - (trip.until - this.state.tick) / span));
    const route = this.tripRoute();
    const rolled = route?.moving && route.length > 0 ? route.traveled / route.length : 0;
    switch (trip.phase) {
      case 'wartet': return 0;
      case 'laden': return 0.1 * timed(LOAD_TICKS);
      case 'hin': return 0.1 + 0.35 * rolled;
      case 'handel': return 0.45 + 0.1 * timed(TRADE_TICKS);
      case 'zurueck': return 0.55 + 0.35 * rolled;
      case 'abladen': return 0.9 + 0.1 * timed(LOAD_TICKS);
    }
  }

  // ------------------------------------------------------------ Zeitschritt

  tick(): void {
    const s = this.state;
    s.tick++;
    if (s.tick % TICKS_PER_HOUR === 0) this.hourly(Math.round(this.hours) % 24);
    const hours = this.hours;
    for (const agent of s.agents) {
      agent.px = agent.x;
      agent.pz = agent.z;
      if (agent.route) {
        if (this.walk(agent)) this.arrived(agent, hours);
        continue;
      }
      if (agent.role === 'knecht') this.updateCarter(agent, hours);
      else if (agent.role === 'geselle' || agent.role === 'lehrling') this.updateCraftsman(agent, hours);
      else if (s.tick >= agent.until) this.decideCitizen(agent, hours);
    }
    if (s.tick % 30 === 0 && isWorkTime(hours)) this.watchWorkshop();
  }

  /** Meldet in der Chronik, wenn die Werkstatt zum Stillstand kommt – je Ursache einmal. */
  private watchWorkshop(): void {
    const s = this.state;
    const problem = this.workshopStatus().problem?.text ?? null;
    if (problem && problem !== s.stalled) this.log(`Die Werkstatt steht still. ${problem}`, 'schlecht');
    s.stalled = problem;
  }

  private hourly(hour: number): void {
    const s = this.state;
    if (hour > MARKET_OPEN && hour <= MARKET_CLOSE) market.drift(s.market);
    if (hour === MARKET_OPEN) this.marketNews();
    if (hour === 7 && s.daily && !s.trip) {
      const sell: Amounts = {};
      for (const good of GOODS) sell[good.id] = Math.min(s.daily.sell[good.id] ?? 0, s.storage[good.id]);
      this.dispatch({ sell, buy: s.daily.buy });
    }
    if (hour === 18) {
      const wages = this.wages;
      this.spend(wages);
      this.log(`Feierabend. Löhne gezahlt: ${wages} Groschen.`, s.money < 0 ? 'schlecht' : 'neutral');
      if (s.money < 0) this.log('Die Kasse ist leer – du stehst in der Kreide.', 'schlecht');
    }
    if (hour === 21) {
      const result = s.balance.income - s.balance.expenses;
      this.log(
        `Tagesbilanz: ${s.balance.income} Groschen eingenommen, ${s.balance.expenses} ausgegeben.`,
        result >= 0 ? 'gut' : 'schlecht',
      );
      s.balance = { income: 0, expenses: 0 };
    }
  }

  private marketNews(): void {
    const s = this.state;
    const good = GOODS[Math.floor(this.random() * GOODS.length)];
    if (this.random() < 0.5) {
      s.market[good.id] *= 0.55;
      this.log(`Marktbericht: ${good.name} ist heute knapp.`, 'neutral');
    } else {
      s.market[good.id] += good.target * 0.7;
      this.log(`Marktbericht: ${good.name} ist heute reichlich zu haben.`, 'neutral');
    }
  }

  // ------------------------------------------------------------ Figuren

  private populate(): void {
    const { nav, world } = this;
    const homes = world.houses
      .map((house, i) => ({ door: nav.doors[i], far: Math.hypot(house.x - world.market.x, house.z - world.market.z), barn: house.variant === 'scheune' }))
      .filter((h) => !h.barn);
    const residents = Math.min(58, homes.length);
    for (let i = 0; i < residents; i++) {
      // nahe am Markt wohnen mehr Leute, die tagsüber unterwegs sind
      let best = 0;
      let bestScore = -Infinity;
      homes.forEach((home, j) => {
        const score = -home.far * (0.5 + this.random());
        if (score > bestScore) { best = j; bestScore = score; }
      });
      const [home] = homes.splice(best, 1);
      this.addAgent({
        role: 'buerger', home: home.door, female: this.random() < 0.5,
        wake: 4.8 + this.random() * 2.2, bed: 19.5 + this.random() * 3,
      });
    }
    world.stalls.forEach((_, stall) => {
      const door = nav.doors[Math.floor(this.random() * nav.doors.length)];
      this.addAgent({
        role: 'haendler', home: door, female: this.random() < 0.5, stall,
        wake: 5.1 + this.random() * 0.6, bed: MARKET_CLOSE,
      });
    });
    const door = nav.yard.tuer;
    this.addAgent({ role: 'geselle', name: MEN[0], home: door, wage: HIRE.geselle.wage, skill: HIRE.geselle.skill, slot: 0 });
    this.addAgent({ role: 'lehrling', name: MEN[1], home: door, wage: HIRE.lehrling.wage, skill: HIRE.lehrling.skill, slot: 1 });
    this.addAgent({ role: 'knecht', name: MEN[2], home: door, wage: KNECHT_WAGE });
  }

  private addAgent(init: Partial<Agent> & { role: Role; home: number }): Agent {
    const s = this.state;
    const x = this.nav.x[init.home];
    const z = this.nav.z[init.home];
    const wake = init.wake ?? 5.5;
    const agent: Agent = {
      id: s.nextId++, name: '', female: false, look: this.random(),
      x, z, px: x, pz: z, heading: 0, inside: true, act: 'steht', node: init.home,
      route: null, step: 0, until: s.tick + this.ticksUntil(wake),
      wake, bed: 21, lane: 0.3 + this.random() * 0.7, stall: -1,
      wage: 0, skill: 0, slot: -1, job: null,
      ...init,
    };
    s.agents.push(agent);
    return agent;
  }

  private ticksUntil(hour: number): number {
    const wait = (((hour - this.hours) % 24) + 24) % 24;
    return Math.max(1, Math.ceil(wait * TICKS_PER_HOUR));
  }

  /** Schickt die Figur zum Wegknoten. false, wenn kein Weg dorthin führt. */
  private go(agent: Agent, destination: number): boolean {
    const nodes = this.nav.route(agent.node, destination);
    if (!nodes) {
      agent.until = this.state.tick + TICKS_PER_HOUR / 2;
      return false;
    }
    const points = this.nav.polyline(nodes, agent.lane, agent.x, agent.z);
    if (nodes.length === 1) points.push(this.nav.x[destination], this.nav.z[destination]);
    if (this.nav.kind[destination] === MARKET) {
      // auf dem Markt bleibt man irgendwo in der Nähe stehen, nicht im Raster
      points[points.length - 2] = this.nav.x[destination] + (this.random() - 0.5) * 1.6;
      points[points.length - 1] = this.nav.z[destination] + (this.random() - 0.5) * 1.6;
    }
    agent.route = points;
    agent.step = 1;
    agent.node = destination;
    agent.inside = false;
    agent.act = 'geht';
    return true;
  }

  /** Ein Schritt entlang des Wegs. true, wenn das Ziel erreicht ist. */
  private walk(agent: Agent): boolean {
    const route = agent.route!;
    let left = WALK;
    while (left > 0) {
      if (agent.step * 2 >= route.length) break;
      const dx = route[agent.step * 2] - agent.x;
      const dz = route[agent.step * 2 + 1] - agent.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.02) agent.heading = Math.atan2(dx, dz);
      if (distance > left) {
        agent.x += (dx / distance) * left;
        agent.z += (dz / distance) * left;
        return false;
      }
      agent.x += dx;
      agent.z += dz;
      left -= distance;
      agent.step++;
    }
    if (agent.step * 2 < route.length) return false;
    agent.route = null;
    return true;
  }

  private arrived(agent: Agent, hours: number): void {
    const s = this.state;
    const { nav } = this;
    agent.act = 'steht';
    if (!Number.isNaN(nav.face[agent.node])) agent.heading = nav.face[agent.node];
    if (nav.kind[agent.node] === DOOR) agent.inside = true;

    if (agent.role === 'knecht') {
      const trip = s.trip;
      if (trip?.phase === 'hin' && agent.node === nav.cartMarket) {
        trip.phase = 'handel';
        trip.until = s.tick + TRADE_TICKS + (this.marketOpen ? 0 : this.ticksUntil(MARKET_OPEN));
      } else if (trip?.phase === 'zurueck' && agent.node === nav.yard.karren) {
        trip.phase = 'abladen';
        trip.until = s.tick + LOAD_TICKS;
      } else if (agent.node === nav.yard.karren) {
        agent.heading = s.cart.heading;
      }
      return;
    }
    if (agent.role !== 'buerger' && agent.role !== 'haendler') return;

    const night = hours >= agent.bed || hours < agent.wake;
    if (agent.node === agent.home) {
      agent.until = s.tick + (night ? this.ticksUntil(agent.wake) : Math.round((0.4 + this.random() * 1.1) * TICKS_PER_HOUR));
    } else if (agent.role === 'haendler' && !night) {
      agent.until = s.tick + this.ticksUntil(agent.bed);
    } else if (agent.inside) {
      agent.until = s.tick + Math.round((0.3 + this.random() * 0.7) * TICKS_PER_HOUR);
    } else {
      agent.until = s.tick + Math.round((0.12 + this.random() * 0.55) * TICKS_PER_HOUR);
    }
  }

  private decideCitizen(agent: Agent, hours: number): void {
    const { nav } = this;
    const night = hours >= agent.bed || hours < agent.wake;
    if (night) {
      if (agent.node === agent.home) agent.until = this.state.tick + this.ticksUntil(agent.wake);
      else this.go(agent, agent.home);
      return;
    }
    const any = (list: number[]) => list[Math.floor(this.random() * list.length)];
    let destination: number;
    const roll = this.random();
    if (agent.role === 'haendler') destination = nav.stallBack[agent.stall];
    else if (hours >= agent.bed - 1.5) destination = agent.home; // abends kein weiter Weg mehr
    else if (roll < 0.4) destination = any(nav.stallFront);
    else if (roll < 0.6) destination = any(nav.strollNodes);
    else if (roll < 0.7) destination = any(nav.wellSpots);
    else if (roll < 0.85) {
      // Besuch in der Nachbarschaft: die nächste von drei zufälligen Türen
      destination = any(nav.doors);
      for (let i = 0; i < 2; i++) {
        const other = any(nav.doors);
        if (Math.hypot(nav.x[other] - agent.x, nav.z[other] - agent.z) < Math.hypot(nav.x[destination] - agent.x, nav.z[destination] - agent.z)) {
          destination = other;
        }
      }
    } else destination = agent.home;
    if (destination === agent.node) agent.until = this.state.tick + TICKS_PER_HOUR / 4;
    else this.go(agent, destination);
  }

  // ------------------------------------------------------------ Werkstatt

  /** Vor das Haus tritt nur, wer ein Stück in Arbeit hat; sonst bleibt das Gesinde drinnen. */
  private updateCraftsman(agent: Agent, hours: number): void {
    const place = this.nav.yard[SLOTS[agent.slot]];
    if (isWorkTime(hours)) agent.job ??= this.takeJob(agent);
    if (isWorkTime(hours) && agent.job) {
      if (agent.node !== place) this.go(agent, place);
      else this.produce(agent);
    } else {
      agent.act = 'steht';
      if (!agent.inside) this.go(agent, this.nav.yard.tuer);
    }
  }

  private produce(agent: Agent): void {
    const s = this.state;
    if (!agent.job) return;
    agent.act = 'arbeitet';
    agent.job.progress += agent.skill;
    if (agent.job.progress < agent.job.need) return;

    const recipe = RECIPE[agent.job.recipe];
    s.storage[recipe.output] += recipe.amount;
    const order = s.orders.find((o) => o.id === agent.job!.order);
    agent.job = null;
    if (!order) return;
    order.done++;
    if (order.total > 0 && order.done >= order.total) {
      this.removeOrder(order.id);
      this.log(`Auftrag erledigt: ${order.total}× ${recipe.name}.`, 'gut');
    }
  }

  /** Was die Figur hindert, den Auftrag zu beginnen; null, wenn sie anfangen kann. */
  private obstacle(order: Order, agent: Agent): Obstacle | null {
    const s = this.state;
    const recipe = RECIPE[order.recipe];
    if (recipe.master && agent.role !== 'geselle') return 'meister';
    const running = s.agents.filter((a) => a.job?.order === order.id).length;
    if (order.total > 0 && order.done + running >= order.total) return 'vergeben';
    const inputs = Object.entries(recipe.inputs) as [GoodId, number][];
    if (inputs.some(([good, n]) => s.storage[good] < n)) return 'material';
    const after = this.storageWeight - weightOf(recipe.inputs) + GOOD[recipe.output].weight * recipe.amount;
    return after > STORAGE_CAPACITY ? 'lager' : null;
  }

  /** Erster Auftrag im Buch, den die Figur beherrscht und für den Material und Lagerplatz da sind. */
  private takeJob(agent: Agent): Job | null {
    const s = this.state;
    const order = s.orders.find((candidate) => !this.obstacle(candidate, agent));
    if (!order) return null;
    const recipe = RECIPE[order.recipe];
    for (const [good, n] of Object.entries(recipe.inputs) as [GoodId, number][]) s.storage[good] -= n;
    return { order: order.id, recipe: recipe.id, progress: 0, need: recipe.hours * TICKS_PER_HOUR };
  }

  // ------------------------------------------------------------ Karren

  private updateCarter(agent: Agent, hours: number): void {
    const s = this.state;
    const { nav } = this;
    const trip = s.trip;
    const spot = nav.yard.karren;
    const rest = () => {
      agent.act = 'steht';
      if (!agent.inside) this.go(agent, nav.yard.tuer);
    };

    if (!trip) {
      rest(); // ohne Befehl bleibt der Knecht im Haus
      return;
    }
    switch (trip.phase) {
      case 'wartet':
        if (hours < MARKET_OPEN || hours >= LAST_DEPARTURE) rest();
        else if (agent.node !== spot) this.go(agent, spot);
        else {
          agent.heading = s.cart.heading;
          s.cart.attached = true;
          trip.phase = 'laden';
          trip.until = s.tick + LOAD_TICKS;
        }
        break;
      case 'laden':
        agent.act = 'arbeitet';
        if (s.tick < trip.until) break;
        s.cart.loaded = weightOf(trip.cargo) > 0;
        trip.phase = 'hin';
        this.go(agent, nav.cartMarket);
        break;
      case 'handel':
        if (s.tick < trip.until) break;
        this.trade(agent, trip);
        s.cart.loaded = weightOf(trip.cargo) > 0;
        trip.phase = 'zurueck';
        this.go(agent, spot);
        break;
      case 'abladen':
        agent.act = 'arbeitet';
        if (s.tick < trip.until) break;
        for (const good of GOODS) s.storage[good.id] += trip.cargo[good.id];
        s.cart = { heading: agent.heading, attached: false, loaded: false };
        s.trip = null;
        agent.act = 'steht';
        break;
      default: // 'hin' und 'zurueck' enden in arrived(); ohne Weg neu ansetzen
        this.go(agent, trip.phase === 'hin' ? nav.cartMarket : spot);
    }
  }

  private trade(agent: Agent, trip: Trip): void {
    const s = this.state;
    const sold: Amounts = {};
    let income = 0;
    for (const good of GOODS) {
      const count = trip.cargo[good.id];
      if (count === 0) continue;
      income += market.sell(s.market, good.id, count);
      sold[good.id] = count;
      trip.cargo[good.id] = 0;
    }
    s.money += income;
    s.balance.income += income;

    const bought: Amounts = {};
    let cost = 0;
    let short = false;
    for (const good of GOODS) {
      const wanted = trip.buy[good.id] ?? 0;
      if (wanted === 0) continue;
      const result = market.buy(s.market, good.id, wanted, s.money - cost);
      cost += result.cost;
      trip.cargo[good.id] += result.bought;
      if (result.bought > 0) bought[good.id] = result.bought;
      if (result.bought < wanted) short = true;
    }
    this.spend(cost);

    const parts: string[] = [];
    if (income > 0) parts.push(`verkauft ${pieces(sold)} für ${income} Groschen`);
    if (cost > 0) parts.push(`kauft ${pieces(bought)} für ${cost} Groschen`);
    if (parts.length > 0) this.log(`${agent.name} ${parts.join(' und ')}.`, 'gut');
    if (short) this.log(`${agent.name} konnte nicht alles einkaufen – Geld oder Ware am Markt reichten nicht.`, 'schlecht');
  }

  // ------------------------------------------------------------ Hilfen

  private spend(amount: number): void {
    this.state.money -= amount;
    this.state.balance.expenses += amount;
  }

  private log(text: string, tone: Tone): void {
    const { log } = this.state;
    log.push({ tick: this.state.tick, text, tone });
    if (log.length > 60) log.shift();
  }

  /** Zufallszahl in [0, 1); der Zustand des Generators liegt im Spielstand. */
  private random(): number {
    const s = this.state;
    s.seed = (s.seed + 0x6d2b79f5) >>> 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
