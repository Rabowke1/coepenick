// Spielzustand und Zeitschritt. Rechnet in festen Schritten von zehn
// Spielsekunden, kennt kein Three.js und keinen Browser und ist mit festem
// Startwert reproduzierbar. Der Zustand ist reines JSON (Spielstand).
import {
  GOOD, GOODS, RECIPE, emptyStock, weightOf,
  type Amounts, type GoodId, type RecipeId, type Stock,
} from './goods.ts';
import * as economy from './economy.ts';
import * as market from './market.ts';
import { DOOR, MARKET, Nav, SLOTS, type WorldInput } from './nav.ts';
import { FITTING, FITTINGS, ROMAN, STAGES, type Cost, type FittingId } from './workshop.ts';

export const TICKS_PER_HOUR = 360;
export const TICKS_PER_DAY = 24 * TICKS_PER_HOUR;
/** Schrittweite der Figuren: 60 m je Spielstunde */
const WALK = 60 / TICKS_PER_HOUR;
export const WORK_SHIFTS = [[6, 12], [13, 18]];
export const MARKET_OPEN = 6;
export const MARKET_CLOSE = 19;
/** Nach dieser Stunde bricht der Karren nicht mehr auf – der Markt wäre zu, bis er ankommt. */
export const LAST_DEPARTURE = 17;
export const CART_CAPACITY = 40;
export const HIRE = {
  geselle: { label: 'Geselle', wage: 14, skill: 1, fee: 40 },
  lehrling: { label: 'Lehrling', wage: 6, skill: 0.6, fee: 10 },
} as const;
const KNECHT_WAGE = 8;
/** Abstand zwischen Knecht (an der Deichsel) und Achse des Karrens */
export const CART_HITCH = 1.9;
const LOAD_TICKS = TICKS_PER_HOUR / 3;
const TRADE_TICKS = TICKS_PER_HOUR / 2;
const SAVE_VERSION = 4;

const MEN = ['Hinrich', 'Tile', 'Clawes', 'Mertin', 'Jacob', 'Bartold', 'Kersten', 'Wilke', 'Arnd', 'Heyne', 'Lorenz', 'Peter'];

export type Role = 'buerger' | 'haendler' | 'geselle' | 'lehrling' | 'knecht' | 'zimmermann';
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

/** Laufender Bau: die nächste Ausbaustufe oder eine Ausstattung */
export interface Build {
  kind: 'stufe' | 'ausstattung';
  /** Zielstufe oder Ausstattung */
  target: number | FittingId;
  /** geleistete Arbeit in Zeitschritten */
  progress: number;
  need: number;
}

export interface WorkshopState {
  level: number;
  fittings: FittingId[];
  build: Build | null;
}

export type Tone = 'gut' | 'schlecht' | 'neutral' | 'markt';

// ------------------------------------------------------------ Kassenbuch

export type Category = 'laden' | 'markt' | 'loehne' | 'einkauf' | 'ausbau' | 'anwerbung';
export const CATEGORIES: { id: Category; name: string; income: boolean }[] = [
  { id: 'laden', name: 'Ladenverkauf', income: true },
  { id: 'markt', name: 'Verkauf am Markt', income: true },
  { id: 'loehne', name: 'Löhne', income: false },
  { id: 'einkauf', name: 'Einkauf am Markt', income: false },
  { id: 'ausbau', name: 'Ausbau und Ausstattung', income: false },
  { id: 'anwerbung', name: 'Handgeld', income: false },
];
/** Einnahmen und Ausgaben eines Tages je Posten (Ausgaben positiv) */
export interface DayBook { day: number; income: Partial<Record<Category, number>>; expenses: Partial<Record<Category, number>> }
/** Eine Buchung; amount ist bei Ausgaben negativ */
export interface Booking { tick: number; category: Category; amount: number; text: string }
export interface Finance { days: DayBook[]; journal: Booking[] }
/** So viele Tage und Buchungen bewahrt das Kassenbuch auf */
export const FINANCE_DAYS = 30;
const JOURNAL_SIZE = 120;

// ------------------------------------------------------------ Laden

/** Fertigwaren, nach denen Kunden im Laden fragen – keine Rohstoffe */
export const SHOP_GOODS: GoodId[] = ['holzgeschirr', 'schemel', 'tisch', 'lehnstuhl', 'truhe', 'kunstkaestchen', 'bettstatt', 'schrank', 'chorgestuehl'];
export const SHOP_OPEN = 7;
export const SHOP_CLOSE = 18;
/** Kunden am Tag je Ausbaustufe bei üblichen Preisen */
const CUSTOMERS_PER_DAY = [0, 6, 9, 13];
export type PricePolicy = 'guenstig' | 'ueblich' | 'teuer';
export const POLICIES: Record<PricePolicy, { name: string; price: number; visitors: number; note: string }> = {
  guenstig: { name: 'günstig', price: 0.95, visitors: 1.35, note: 'etwas unter dem Marktkurs – lockt mehr Kunden' },
  ueblich: { name: 'üblich', price: 1.05, visitors: 1, note: 'knapp über dem Marktkurs' },
  teuer: { name: 'teuer', price: 1.2, visitors: 0.65, note: 'deutlich über dem Marktkurs – weniger Kunden' },
};
export interface ShopDay { visitors: number; served: number; sold: Amounts; income: number; missed: Amounts }
export interface ShopState {
  /** false: Die Ware bleibt dem Karren vorbehalten */
  offer: Partial<Record<GoodId, boolean>>;
  policy: PricePolicy;
  today: ShopDay;
  yesterday: ShopDay | null;
}
function emptyShopDay(): ShopDay {
  return { visitors: 0, served: 0, sold: {}, income: 0, missed: {} };
}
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
  /** Warenwirtschaft der Stadt: Lieferanten, Ereignisse, Preisverlauf */
  economy: economy.EconomyState;
  orders: Order[];
  agents: Agent[];
  cart: { heading: number; attached: boolean; loaded: boolean };
  workshop: WorkshopState;
  trip: Trip | null;
  daily: { sell: Amounts; buy: Amounts } | null;
  finance: Finance;
  shop: ShopState;
  /** zuletzt gemeldeter Grund, aus dem die Werkstatt stillsteht */
  stalled?: string | null;
  log: LogEntry[];
}

const MONTHS: [string, number][] = [
  ['Mai', 31], ['Juni', 30], ['Juli', 31], ['August', 31], ['September', 30], ['Oktober', 31],
  ['November', 30], ['Dezember', 31], ['Januar', 31], ['Februar', 28], ['März', 31], ['April', 30],
];

/** Monatsname zum Tageszähler; Tag 0 ist der 1. Mai 1400. */
export function monthOf(day: number): string {
  const total = MONTHS.reduce((sum, [, length]) => sum + length, 0);
  day %= total;
  for (const [name, length] of MONTHS) {
    if (day < length) return name;
    day -= length;
  }
  return MONTHS[0][0];
}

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

function sum(values: Partial<Record<string, number>>): number {
  return Object.values(values).reduce((total: number, v) => total + (v ?? 0), 0);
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
type Obstacle = 'vergeben' | 'gesperrt' | 'meister' | 'material' | 'lager';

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
      economy: economy.initialEconomy(),
      orders: [],
      agents: [],
      cart: { heading: -Math.PI / 2, attached: false, loaded: false },
      workshop: { level: 1, fittings: [], build: null },
      trip: null,
      daily: null,
      finance: { days: [], journal: [] },
      shop: { offer: {}, policy: 'ueblich', today: emptyShopDay(), yesterday: null },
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
      // Fassung 2 kannte noch keine Warenwirtschaft: der Markt beginnt dann mit dem heutigen Vorrat neu
      if (state.version === 2) {
        state.economy = economy.initialEconomy();
        state.version = 3;
      }
      // Fassung 3 kannte noch kein Kassenbuch und keinen Laden
      if (state.version === 3) {
        state.finance = { days: [], journal: [] };
        state.shop = { offer: {}, policy: 'ueblich', today: emptyShopDay(), yesterday: null };
        delete (state as { balance?: unknown }).balance;
        state.version = SAVE_VERSION;
      }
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

  get month(): string {
    return monthOf(this.day);
  }

  /** Vorrat am Markt, bei dem für die Ware gerade der Grundpreis gilt */
  reference(id: GoodId): number {
    return economy.reference(this.state.economy, id, this.month);
  }

  /** Was der Markt gerade für ein Stück zahlt */
  sellPrice(id: GoodId): number {
    return market.sellPrice(this.state.market, id, this.reference(id));
  }

  /** Was ein Stück am Markt gerade kostet */
  buyPrice(id: GoodId): number {
    return market.buyPrice(this.state.market, id, this.reference(id));
  }

  /** Preisstand gegenüber dem Grundpreis: -1 billig, 0 üblich, 1 teuer */
  trend(id: GoodId): -1 | 0 | 1 {
    return market.trend(this.state.market, id, this.reference(id));
  }

  /** Erlös und Kosten einer geplanten Fuhre zu den heutigen Preisen, ohne etwas zu ändern */
  quote(sell: Amounts, buy: Amounts): { income: number; cost: number } {
    const copy = { ...this.state.market };
    let income = 0;
    let cost = 0;
    for (const good of GOODS) income += market.sell(copy, good.id, sell[good.id] ?? 0, this.reference(good.id));
    for (const good of GOODS) cost += market.buy(copy, good.id, buy[good.id] ?? 0, Infinity, this.reference(good.id)).cost;
    return { income, cost };
  }

  // ------------------------------------------------------------ Laden

  /** true: Kunden bekommen diese Ware im Laden */
  offered(id: GoodId): boolean {
    return SHOP_GOODS.includes(id) && this.state.shop.offer[id] !== false;
  }

  setOffer(id: GoodId, on: boolean): void {
    if (SHOP_GOODS.includes(id)) this.state.shop.offer[id] = on;
  }

  setPolicy(policy: PricePolicy): void {
    if (POLICIES[policy]) this.state.shop.policy = policy;
  }

  /** Was ein Stück im Laden kostet: Marktkurs mit dem Aufschlag der Preisstufe */
  shopPrice(id: GoodId): number {
    const mid = market.midPrice(this.state.market, id, this.reference(id));
    return Math.max(1, Math.round(mid * POLICIES[this.state.shop.policy].price));
  }

  get shopOpen(): boolean {
    return this.hours >= SHOP_OPEN && this.hours < SHOP_CLOSE;
  }

  /** Kunden, die heute im Mittel kommen: Ausbaustufe, Preise und Stadtgeschehen */
  get customersPerDay(): number {
    const s = this.state;
    const mood = economy.FURNITURE.reduce((f, id) => f + economy.demandFactor(s.economy, id, this.month), 0) / economy.FURNITURE.length;
    return CUSTOMERS_PER_DAY[s.workshop.level] * POLICIES[s.shop.policy].visitors * mood;
  }

  /** Schickt ab und zu einen Bürger, der gerade nichts vorhat, zum Laden. */
  private attractCustomer(hours: number): void {
    const chance = this.customersPerDay / ((SHOP_CLOSE - SHOP_OPEN) * 6);
    if (this.random() >= chance) return;
    const door = this.nav.yard.tuer;
    const idle = this.state.agents.filter((a) => a.role === 'buerger' && a.route === null && a.node !== door
      && hours >= a.wake && hours < a.bed - 1.5);
    if (idle.length === 0) return;
    this.go(idle[Math.floor(this.random() * idle.length)], door);
  }

  /** Ein Kunde ist im Laden: Er fragt nach einer Ware und kauft, was da ist. */
  private serveCustomer(agent: Agent): void {
    const s = this.state;
    if (!this.shopOpen) return;
    const today = s.shop.today;
    today.visitors++;
    const weight = (id: GoodId) => GOOD[id].demand * GOOD[id].price * economy.demandFactor(s.economy, id, this.month);
    const pick = (list: GoodId[]) => {
      let roll = this.random() * list.reduce((total, id) => total + weight(id), 0);
      return list.find((id) => (roll -= weight(id)) < 0) ?? list[list.length - 1];
    };
    const available = (id: GoodId) => this.offered(id) && s.storage[id] >= 1;
    let id = pick(SHOP_GOODS);
    if (!available(id)) {
      // Was er wollte, ist nicht da – vielleicht nimmt er etwas anderes
      const others = SHOP_GOODS.filter(available);
      if (others.length === 0 || this.random() < 0.5) {
        today.missed[id] = (today.missed[id] ?? 0) + 1;
        return;
      }
      id = pick(others);
    }
    // Kleinkram wie Holzgeschirr nimmt man gleich mehrfach mit
    const count = Math.min(s.storage[id], Math.max(1, Math.round(12 / GOOD[id].price)));
    const price = this.shopPrice(id) * count;
    s.storage[id] -= count;
    today.served++;
    today.sold[id] = (today.sold[id] ?? 0) + count;
    today.income += price;
    this.book('laden', price, `${agent.female ? 'Eine Kundin' : 'Ein Kunde'} kauft ${count} ${GOOD[id].name}`);
  }

  private closeShop(): void {
    const s = this.state;
    const today = s.shop.today;
    if (today.visitors > 0) {
      const missed = GOODS.filter((g) => (today.missed[g.id] ?? 0) > 0).map((g) => g.name);
      const sold = today.served > 0 ? ` – verkauft ${pieces(today.sold)} für ${today.income} Groschen` : ', verkauft wurde nichts';
      this.log(
        `Ladenschluss: ${today.visitors} ${today.visitors === 1 ? 'Kunde' : 'Kunden'}${sold}.${missed.length > 0 ? ` Vergeblich gefragt nach: ${missed.join(', ')}.` : ''}`,
        today.served > 0 ? 'gut' : 'neutral',
      );
    }
    s.shop.yesterday = today;
  }

  // ------------------------------------------------------------ Nacht

  /** Nach Ladenschluss bis kurz vor Sonnenaufgang lässt sich die Nacht überspringen. */
  get canSleep(): boolean {
    return this.hours >= SHOP_CLOSE || this.hours < MARKET_OPEN - 0.5;
  }

  /** Rechnet die Nacht durch bis 6 Uhr am Morgen. Liefert die Zahl der Zeitschritte. */
  skipNight(): number {
    if (!this.canSleep) return 0;
    const morning = MARKET_OPEN * TICKS_PER_HOUR;
    let steps = 0;
    while (this.state.tick % TICKS_PER_DAY !== morning && steps < TICKS_PER_DAY) {
      this.tick();
      steps++;
    }
    return steps;
  }

  get storageWeight(): number {
    return weightOf(this.state.storage);
  }

  get craftsmen(): Agent[] {
    return this.state.agents.filter((a) => a.role === 'geselle' || a.role === 'lehrling');
  }

  /** Gesinde der Werkstatt: Gesellen, Lehrlinge, Knecht (ohne die Zimmerleute einer Baustelle) */
  get staff(): Agent[] {
    return this.state.agents.filter((a) => a.role === 'geselle' || a.role === 'lehrling' || a.role === 'knecht');
  }

  get stage() {
    return STAGES[this.state.workshop.level - 1];
  }

  get workplaces(): number {
    return this.stage.workplaces;
  }

  get storageCapacity(): number {
    const extra = this.state.workshop.fittings.reduce((sum, id) => sum + (FITTING[id].storage ?? 0), 0);
    return this.stage.storage + extra;
  }

  /** Ausstattungsplätze der jetzigen Stufe, die noch frei sind (ein laufender Einbau belegt einen) */
  get freeSlots(): number {
    const { fittings, build } = this.state.workshop;
    return this.stage.slots - fittings.length - (build?.kind === 'ausstattung' ? 1 : 0);
  }

  /** true, wenn die Werkstatt das Rezept fertigen kann (Ausstattung vorhanden) */
  unlocked(recipe: RecipeId): boolean {
    const needs = RECIPE[recipe].needs;
    return !needs || this.state.workshop.fittings.includes(needs);
  }

  /** Arbeitsstunden eines Gesellen für das Rezept, mit allen Erleichterungen der Ausstattung */
  hoursFor(recipe: RecipeId): number {
    let hours = RECIPE[recipe].hours;
    for (const id of this.state.workshop.fittings) {
      const faster = FITTING[id].faster;
      if (faster?.recipe === recipe) hours *= faster.factor;
    }
    return hours;
  }

  /** Was an Geld und Ware fehlt, um die Kosten zu bezahlen; null, wenn alles da ist. */
  lacking(cost: Cost): string | null {
    const s = this.state;
    const missing = GOODS.filter((g) => (cost.goods[g.id] ?? 0) > s.storage[g.id])
      .map((g) => `${g.name} (${(cost.goods[g.id] ?? 0) - s.storage[g.id]})`);
    if (s.money < cost.money) missing.unshift(`${cost.money - s.money} Groschen`);
    return missing.length > 0 ? `Es fehlen noch: ${missing.join(', ')}.` : null;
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

  /** Legt einen Auftrag an. Liefert eine Fehlermeldung oder null. */
  addOrder(recipe: RecipeId, total: number): string | null {
    const needs = RECIPE[recipe].needs;
    if (needs && !this.unlocked(recipe)) return `Für ${RECIPE[recipe].name} braucht die Werkstatt erst: ${FITTING[needs].name}.`;
    this.state.orders.push({ id: this.state.nextId++, recipe, total: Math.max(0, Math.floor(total)), done: 0 });
    return null;
  }

  // ------------------------------------------------------------ Ausbau

  /** Beginnt den Ausbau zur nächsten Stufe. Liefert eine Fehlermeldung oder null. */
  upgrade(): string | null {
    const s = this.state;
    const next = STAGES[s.workshop.level];
    if (!next) return 'Die Werkstatt ist voll ausgebaut.';
    if (s.workshop.build) return 'Es wird schon gebaut.';
    const lacking = this.lacking(next.cost);
    if (lacking) return lacking;
    this.pay(next.cost, `Ausbau zur ${next.name}`);
    this.startBuild('stufe', next.level, next.hours, next.builders);
    this.log(`Der Ausbau zur ${next.name} beginnt. Die Zimmerleute rücken an.`, 'neutral');
    return null;
  }

  /** Baut eine Ausstattung ein. Liefert eine Fehlermeldung oder null. */
  install(id: FittingId): string | null {
    const s = this.state;
    const fitting = FITTING[id];
    if (!fitting) return 'Diese Ausstattung gibt es nicht.';
    if (s.workshop.fittings.includes(id)) return `${fitting.name} ist schon eingebaut.`;
    if (s.workshop.build) return 'Es wird schon gebaut.';
    if (s.workshop.level < fitting.stage) return `${fitting.name} passt erst in die ${STAGES[fitting.stage - 1].name} (Stufe ${ROMAN[fitting.stage]}).`;
    if (this.freeSlots <= 0) {
      return s.workshop.level < 3 ? 'Alle Plätze für Ausstattung sind belegt. Ein Ausbau schafft Platz.' : 'Alle Plätze für Ausstattung sind belegt.';
    }
    const lacking = this.lacking(fitting.cost);
    if (lacking) return lacking;
    this.pay(fitting.cost, `Einbau: ${fitting.name}`);
    this.startBuild('ausstattung', id, fitting.hours, [fitting.node]);
    this.log(`Ein Zimmermann beginnt mit dem Einbau: ${fitting.name}.`, 'neutral');
    return null;
  }

  /** Baut eine Ausstattung wieder aus (ohne Erstattung) und gibt ihren Platz frei. */
  uninstall(id: FittingId): void {
    const s = this.state;
    if (!s.workshop.fittings.includes(id)) return;
    s.workshop.fittings = s.workshop.fittings.filter((f) => f !== id);
    // Aufträge, die nun nicht mehr gehen, bleiben im Buch stehen und warten
    this.log(`${FITTING[id].name} ist abgebaut.`, 'neutral');
  }

  /** Stand des laufenden Baus von 0 bis 1 */
  buildProgress(): number {
    const build = this.state.workshop.build;
    return build ? Math.min(1, build.progress / build.need) : 0;
  }

  private pay(cost: Cost, text: string): void {
    const s = this.state;
    for (const good of GOODS) s.storage[good.id] -= cost.goods[good.id] ?? 0;
    if (cost.money > 0) this.book('ausbau', -cost.money, text);
  }

  private startBuild(kind: Build['kind'], target: Build['target'], hours: number, spots: string[]): void {
    const s = this.state;
    s.workshop.build = { kind, target, progress: 0, need: Math.round(hours * TICKS_PER_HOUR) };
    // Die Zimmerleute wohnen irgendwo in der Stadt und kommen bei Tag zur Baustelle
    const doors = this.world.houses.map((h, i) => (h.variant === 'scheune' ? -1 : this.nav.doors[i])).filter((d) => d >= 0);
    spots.forEach((spot, i) => {
      const home = doors[Math.floor(this.random() * doors.length)];
      const name = MEN[(s.nextId + i * 5) % MEN.length];
      this.addAgent({ role: 'zimmermann', name, home, slot: this.nav.yard[spot] });
    });
  }

  private finishBuild(): void {
    const s = this.state;
    const build = s.workshop.build!;
    s.workshop.build = null;
    if (build.kind === 'stufe') {
      s.workshop.level = build.target as number;
      const stage = this.stage;
      this.log(`Der Ausbau ist vollendet: Deine Werkstatt ist jetzt eine ${stage.name}. ${stage.workplaces} Arbeitsplätze, Lager für ${stage.storage} Traglasten.`, 'gut');
    } else {
      const fitting = FITTING[build.target as FittingId];
      s.workshop.fittings.push(fitting.id);
      this.log(`${fitting.name} ist eingebaut: ${fitting.effect}.`, 'gut');
    }
  }

  private updateBuilder(agent: Agent, hours: number): void {
    const build = this.state.workshop.build;
    if (build && isWorkTime(hours)) {
      if (agent.node !== agent.slot) this.go(agent, agent.slot);
      else agent.act = 'arbeitet';
    } else {
      agent.act = 'steht';
      if (!agent.inside && agent.node !== agent.home) this.go(agent, agent.home);
    }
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
    if (taken.length >= this.workplaces) {
      return this.state.workshop.level < STAGES.length
        ? 'In der Werkstatt ist kein Arbeitsplatz mehr frei. Ein Ausbau schafft Platz.'
        : 'In der Werkstatt ist kein Arbeitsplatz mehr frei.';
    }
    if (s.money < terms.fee) return `Das Handgeld von ${terms.fee} Groschen fehlt.`;
    const used = new Set(this.staff.map((a) => a.name));
    const name = MEN.find((n) => !used.has(n)) ?? `Gesell ${s.nextId}`;
    this.book('anwerbung', -terms.fee, `Handgeld für ${name} (${terms.label})`);
    const slot = SLOTS.findIndex((_, i) => i < this.workplaces && !taken.includes(i));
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
    if (obstacles.includes('gesperrt')) return 'braucht Ausstattung für diese Stücke';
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
    const tools = new Set<FittingId>();
    for (const agent of craftsmen) {
      for (const order of s.orders) {
        const obstacle = this.obstacle(order, agent);
        if (!obstacle) return { craftsmen: craftsmen.length, working, problem: null };
        found.add(obstacle);
        if (obstacle === 'gesperrt') tools.add(RECIPE[order.recipe].needs!);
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
    if (found.has('gesperrt')) {
      return status('Ausstattung fehlt', `Es fehlt die Ausstattung: ${FITTINGS.filter((f) => tools.has(f.id)).map((f) => f.name).join(', ')}.`);
    }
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
      else if (agent.role === 'zimmermann') this.updateBuilder(agent, hours);
      else if (s.tick >= agent.until) this.decideCitizen(agent, hours);
    }
    const build = s.workshop.build;
    if (build && isWorkTime(hours) && ++build.progress >= build.need) this.finishBuild();
    // Zimmerleute ohne Baustelle gehen nach Hause und verschwinden dort aus dem Spiel
    if (!s.workshop.build && s.agents.some((a) => a.role === 'zimmermann' && a.inside)) {
      s.agents = s.agents.filter((a) => !(a.role === 'zimmermann' && a.inside));
    }
    if (s.tick % 30 === 0 && isWorkTime(hours)) this.watchWorkshop();
    if (s.tick % 60 === 0 && this.shopOpen) this.attractCustomer(hours);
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
    if (hour > MARKET_OPEN && hour <= MARKET_CLOSE) economy.marketHour(s.market, s.economy, this.month);
    if (hour === MARKET_OPEN) {
      const report = economy.report(s.economy);
      if (report) this.log(report, 'markt');
      for (const text of economy.marketMorning(s.market, s.economy, this.day, this.month, () => this.random())) this.log(text, 'markt');
    }
    if (hour === MARKET_CLOSE) for (const text of economy.marketClose(s.market, s.economy, this.month)) this.log(text, 'markt');
    if (hour === 7 && s.daily && !s.trip) {
      const sell: Amounts = {};
      for (const good of GOODS) sell[good.id] = Math.min(s.daily.sell[good.id] ?? 0, s.storage[good.id]);
      this.dispatch({ sell, buy: s.daily.buy });
    }
    if (hour === SHOP_OPEN) {
      s.shop.today = emptyShopDay();
    }
    if (hour === SHOP_CLOSE) this.closeShop();
    if (hour === 18) {
      const wages = this.wages;
      this.book('loehne', -wages, `Löhne für ${this.staff.length} Leute`);
      this.log(`Feierabend. Löhne gezahlt: ${wages} Groschen.`, s.money < 0 ? 'schlecht' : 'neutral');
      if (s.money < 0) this.log('Die Kasse ist leer – du stehst in der Kreide.', 'schlecht');
    }
    if (hour === 21) {
      const today = this.dayBook(this.day);
      const income = sum(today.income);
      const expenses = sum(today.expenses);
      this.log(`Tagesbilanz: ${income} Groschen eingenommen, ${expenses} ausgegeben.`, income >= expenses ? 'gut' : 'schlecht');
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
    if (agent.role === 'buerger' && agent.node === nav.yard.tuer) this.serveCustomer(agent);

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
    if (!this.unlocked(recipe.id)) return 'gesperrt';
    if (recipe.master && agent.role !== 'geselle') return 'meister';
    const running = s.agents.filter((a) => a.job?.order === order.id).length;
    if (order.total > 0 && order.done + running >= order.total) return 'vergeben';
    const inputs = Object.entries(recipe.inputs) as [GoodId, number][];
    if (inputs.some(([good, n]) => s.storage[good] < n)) return 'material';
    const after = this.storageWeight - weightOf(recipe.inputs) + GOOD[recipe.output].weight * recipe.amount;
    return after > this.storageCapacity ? 'lager' : null;
  }

  /** Erster Auftrag im Buch, den die Figur beherrscht und für den Material und Lagerplatz da sind. */
  private takeJob(agent: Agent): Job | null {
    const s = this.state;
    const order = s.orders.find((candidate) => !this.obstacle(candidate, agent));
    if (!order) return null;
    const recipe = RECIPE[order.recipe];
    for (const [good, n] of Object.entries(recipe.inputs) as [GoodId, number][]) s.storage[good] -= n;
    return { order: order.id, recipe: recipe.id, progress: 0, need: Math.round(this.hoursFor(recipe.id) * TICKS_PER_HOUR) };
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
      income += market.sell(s.market, good.id, count, this.reference(good.id));
      sold[good.id] = count;
      trip.cargo[good.id] = 0;
    }
    if (income > 0) this.book('markt', income, `${agent.name} verkauft ${pieces(sold)}`);

    const bought: Amounts = {};
    let cost = 0;
    let short = false;
    for (const good of GOODS) {
      const wanted = trip.buy[good.id] ?? 0;
      if (wanted === 0) continue;
      const result = market.buy(s.market, good.id, wanted, s.money - cost, this.reference(good.id));
      cost += result.cost;
      trip.cargo[good.id] += result.bought;
      if (result.bought > 0) bought[good.id] = result.bought;
      if (result.bought < wanted) short = true;
    }
    if (cost > 0) this.book('einkauf', -cost, `${agent.name} kauft ${pieces(bought)}`);

    const parts: string[] = [];
    if (income > 0) parts.push(`verkauft ${pieces(sold)} für ${income} Groschen`);
    if (cost > 0) parts.push(`kauft ${pieces(bought)} für ${cost} Groschen`);
    if (parts.length > 0) this.log(`${agent.name} ${parts.join(' und ')}.`, 'gut');
    if (short) this.log(`${agent.name} konnte nicht alles einkaufen – Geld oder Ware am Markt reichten nicht.`, 'schlecht');
  }

  // ------------------------------------------------------------ Hilfen

  /** Bucht Geld in die Kasse (amount > 0) oder aus ihr heraus (amount < 0). */
  private book(category: Category, amount: number, text: string): void {
    const s = this.state;
    if (amount === 0) return;
    s.money += amount;
    const day = this.dayBook(this.day);
    const side = amount > 0 ? day.income : day.expenses;
    side[category] = (side[category] ?? 0) + Math.abs(amount);
    s.finance.journal.push({ tick: s.tick, category, amount, text });
    if (s.finance.journal.length > JOURNAL_SIZE) s.finance.journal.shift();
  }

  /** Kassenbuch eines Tages; legt den heutigen bei Bedarf an. */
  dayBook(day: number): DayBook {
    const { days } = this.state.finance;
    let book = days.find((d) => d.day === day);
    if (!book) {
      book = { day, income: {}, expenses: {} };
      days.push(book);
      days.sort((a, b) => a.day - b.day);
      while (days.length > FINANCE_DAYS) days.shift();
    }
    return book;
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
