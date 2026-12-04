// Spielzustand und Zeitschritt. Rechnet in festen Schritten von zehn
// Spielsekunden, kennt kein Three.js und keinen Browser und ist mit festem
// Startwert reproduzierbar. Der Zustand ist reines JSON (Spielstand).
import {
  GOOD, GOODS, RECIPE, RECIPES, emptyStock, weightOf,
  type Amounts, type GoodId, type RecipeId, type Stock,
} from './goods.ts';
import * as economy from './economy.ts';
import * as growth from './growth.ts';
import * as market from './market.ts';
import { DOOR, MARKET, Nav, SLOTS, type WorldInput } from './nav.ts';
import * as politics from './politics.ts';
import {
  EDICT, ELECTION_HOUR, GRAB, NOTICE_DAYS, OFFICE, PERSON, PERSONS, PLAYER, POWER, SPONSOR_FAVOUR, clamp,
  type Ballot, type EdictDef, type OfficeId, type PersonState, type PoliticsState, type PowerId,
} from './politics.ts';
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
const SAVE_VERSION = 6;
/** Aufschlag auf Marktverkäufe ab dem Amt des Marktmeisters (bester Platz am Markt) */
const MARKET_BONUS = 1.05;
/** Ab dieser Stunde machen sich die Ratsherren am Wahltag auf den Weg; Figuren gehen nur 60 m in der Stunde */
const SESSION_CALL = 8;
/** Ende der Ratssitzung */
const SESSION_END = 11;
/** Stiftung an das Spital */
export const DONATION = 40;
/** Tage, die Wolters Werkstatt nach dem Bankrott leer steht */
const WOLTER_GONE = 40;

/** Familien, die nach Köpenick ziehen */
const FAMILIES = ['Krüger', 'Schulte', 'Wendland', 'Lemke', 'Rietz', 'Mahlow', 'Buchholz', 'Gericke', 'Zernikow', 'Schmeling', 'Kossät', 'Paetsch', 'Ziethen', 'Grieben', 'Hasse', 'Möllendorf'];
const MEN = ['Hinrich', 'Tile', 'Clawes', 'Mertin', 'Jacob', 'Bartold', 'Kersten', 'Wilke', 'Arnd', 'Heyne', 'Lorenz', 'Peter'];

export type Role = 'buerger' | 'haendler' | 'geselle' | 'lehrling' | 'knecht' | 'zimmermann' | 'ratsherr';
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
  /** Ratsherren und Amtsträger: Id der Person in der Stadtpolitik */
  person?: string;
  /** Zimmerleute einer Baustelle der Stadt: Index des Bauplatzes */
  site?: number;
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

export type Category = 'laden' | 'markt' | 'amt' | 'stadtkasse' | 'loehne' | 'einkauf' | 'ausbau' | 'anwerbung' | 'politik' | 'strafe';
export const CATEGORIES: { id: Category; name: string; income: boolean }[] = [
  { id: 'laden', name: 'Ladenverkauf', income: true },
  { id: 'markt', name: 'Verkauf am Markt', income: true },
  { id: 'amt', name: 'Sold und Aufträge der Stadt', income: true },
  { id: 'stadtkasse', name: 'Aus der Stadtkasse', income: true },
  { id: 'loehne', name: 'Löhne', income: false },
  { id: 'einkauf', name: 'Einkauf am Markt', income: false },
  { id: 'ausbau', name: 'Ausbau und Ausstattung', income: false },
  { id: 'anwerbung', name: 'Handgeld', income: false },
  { id: 'politik', name: 'Gebühren, Geschenke, Stiftungen', income: false },
  { id: 'strafe', name: 'Strafen', income: false },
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
  /** Ämter, Rat und Stadtkasse */
  politics: PoliticsState;
  /** Einwohner, Wohlstand und Baustellen der Stadt */
  growth: growth.GrowthState;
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

/** Amt im Genitiv mit Artikel: „das Amt des Marktmeisters", „die Wahl eines Ratsherrn" */
function genitive(office: OfficeId): string {
  return office === 'ratsherr' ? 'eines Ratsherrn' : `des ${OFFICE[office].name}s`;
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

export interface TownStatus {
  inhabitants: number;
  /** Einwohner gegenüber dem Beginn */
  factor: number;
  prosperity: number;
  /** Wohlstand, auf den die Stadt zustrebt, und seine Bestandteile (0..1, Ereignisse in Punkten) */
  target: number;
  supply: number;
  treasury: number;
  events: number;
  pressure: number;
  /** Zuzug je Tag beim jetzigen Wohlstand */
  daily: number;
  built: number;
  plots: number;
  sites: { plot: number; name: string; place: string; progress: number; missing: string }[];
}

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
  /** Plätze vor dem Rathaus, an denen sich der Rat versammelt */
  private spots: number[] | null = null;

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
      politics: politics.initialPolitics(0, (list) => list[0]),
      growth: growth.initialGrowth(),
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
    game.announceElections(NOTICE_DAYS - 1); // die Ausschreibungen von heute meldete schon der Morgen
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
        state.version = 4;
      }
      // Fassung 4 kannte noch keine Ämter: Der Rat wird mit seinen Mitgliedern eingesetzt
      const council = state.version === 4;
      if (council) {
        state.economy.edicts = [];
        state.version = 5;
      }
      // Fassung 5 kannte das Neubauviertel noch nicht: Seine Wegknoten hängen hinten an
      const grown = state.version === 5;
      if (grown) {
        state.growth = growth.initialGrowth();
        state.version = SAVE_VERSION;
      }
      const game = new Game(world, state, 0);
      if (grown && state.nodes === game.nav.baseCount) state.nodes = game.nav.x.length;
      if (state.version !== SAVE_VERSION || state.nodes !== game.nav.x.length || !Array.isArray(state.agents)) return null;
      if (grown) game.log('Vor der Kirchgasse ist die Neue Gasse abgesteckt. Geht es der Stadt gut, ziehen Leute zu und bauen dort.', 'neutral');
      if (council) {
        const day = game.day;
        state.politics = politics.initialPolitics(day, (list) => list[Math.floor(game.random() * list.length)]);
        game.addCouncillors();
        game.announceElections(NOTICE_DAYS);
        game.log('Im Rathaus am Markt werden Ämter vergeben. Wer Ansehen hat, kann sich bewerben – vom Brunnenmeister bis zum Bürgermeister.', 'neutral');
      }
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
    // Ein angesehener Meister zieht mehr Kundschaft an
    const fame = 1 + Math.max(0, s.politics.reputation - 30) / 250;
    // mood enthält schon die Größe der Stadt (economy: Einwohner wirken wie ein Nachfragefaktor)
    return CUSTOMERS_PER_DAY[s.workshop.level] * POLICIES[s.shop.policy].visitors * mood * fame;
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
      this.repute(6);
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
      else if (agent.role === 'zimmermann') {
        if (agent.site === undefined) this.updateBuilder(agent, hours);
        else this.updateSiteBuilder(agent, hours);
      }
      else if (s.tick >= agent.until) this.decideCitizen(agent, hours);
    }
    const build = s.workshop.build;
    if (build && isWorkTime(hours) && ++build.progress >= build.need) this.finishBuild();
    // Zimmerleute ohne Baustelle gehen nach Hause und verschwinden dort aus dem Spiel
    if (!s.workshop.build && s.agents.some((a) => a.role === 'zimmermann' && a.site === undefined && a.inside)) {
      s.agents = s.agents.filter((a) => !(a.role === 'zimmermann' && a.site === undefined && a.inside));
    }
    // Häuser der Stadt wachsen in der Arbeitszeit, sobald der Baustoff da ist
    if (s.growth.sites.length > 0 && isWorkTime(hours)) {
      for (const site of [...s.growth.sites]) {
        if (!growth.lacking(site) && ++site.progress >= site.need) this.finishSite(site);
      }
    }
    if (s.tick % 60 === 0 && s.agents.some((a) => a.site !== undefined && a.inside && !s.growth.sites.some((x) => x.plot === a.site))) {
      s.agents = s.agents.filter((a) => !(a.site !== undefined && a.inside && !s.growth.sites.some((x) => x.plot === a.site)));
    }
    if (s.tick % 30 === 0 && isWorkTime(hours)) this.watchWorkshop();
    if (s.tick % 60 === 0 && this.shopOpen) this.attractCustomer(hours);
    if (s.tick % 30 === 0 && hours >= SESSION_CALL && hours < SESSION_END) this.summonCouncil(hours);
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
    if (hour > MARKET_OPEN && hour <= MARKET_CLOSE) {
      economy.marketHour(s.market, s.economy, this.month);
      // Baustellen der Stadt kaufen Bauholz und Beschläge
      const bought = growth.buyMaterial(s.growth, s.market);
      for (const [id, amount] of Object.entries(bought) as [GoodId, number][]) s.economy.today.used[id] += amount;
    }
    if (hour === MARKET_OPEN) {
      const report = economy.report(s.economy);
      if (report) this.log(report, 'markt');
      this.cityMorning();
      this.growthMorning();
      for (const text of economy.marketMorning(s.market, s.economy, this.day, this.month, () => this.random())) this.log(text, 'markt');
    }
    if (hour === ELECTION_HOUR) this.holdElections();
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
      this.paySalaries();
      if (s.money < 0) {
        this.log('Die Kasse ist leer – du stehst in der Kreide. Das spricht sich herum.', 'schlecht');
        this.repute(-1);
      }
    }
    if (hour === 21) {
      const today = this.dayBook(this.day);
      const income = sum(today.income);
      const expenses = sum(today.expenses);
      this.log(`Tagesbilanz: ${income} Groschen eingenommen, ${expenses} ausgegeben.`, income >= expenses ? 'gut' : 'schlecht');
    }
  }

  // ------------------------------------------------------------ Wachstum der Stadt

  /** Einwohner, Wohlstand und Baustellen, für Übersicht und Rathaus */
  townStatus(): TownStatus {
    const s = this.state;
    const g = s.growth;
    const plots = this.world.plots ?? [];
    const conditions = growth.prosperityTarget(this.conditions());
    return {
      inhabitants: g.inhabitants,
      factor: growth.townFactor(g),
      prosperity: g.prosperity,
      target: conditions.target,
      supply: conditions.supply,
      treasury: conditions.treasury,
      events: conditions.events,
      pressure: g.pressure,
      daily: growth.dailyPressure(g.prosperity),
      built: g.built.length,
      plots: plots.length,
      sites: g.sites.map((site) => {
        const plot = plots[site.plot];
        const kind = growth.kindOf(plot.variant);
        return {
          plot: site.plot, name: kind.name, place: plot.place ?? 'in der Stadt',
          progress: Math.min(1, site.progress / site.need), missing: growth.missingText(site),
        };
      }),
    };
  }

  private conditions(): growth.Conditions {
    const s = this.state;
    return {
      stock: s.market,
      reference: (id) => this.reference(id),
      treasury: s.politics.treasury,
      events: s.economy.events.map((e) => e.id),
      workshopLevel: s.workshop.level,
    };
  }

  /** Morgens: Wohlstand nachführen, fehlenden Baustoff melden, neue Häuser beginnen. */
  private growthMorning(): void {
    const s = this.state;
    const g = s.growth;
    const plots = this.world.plots ?? [];
    const { target } = growth.prosperityTarget(this.conditions());
    g.prosperity += (target - g.prosperity) * 0.25;
    for (const site of g.sites) {
      if (!growth.lacking(site) || site.reported) continue;
      site.reported = true;
      const plot = plots[site.plot];
      this.log(`Die Baustelle ${plot.place ?? 'in der Stadt'} wartet auf Baustoff vom Markt: ${growth.missingText(site)}.`, 'markt');
    }
    if (growth.nextPlot(g, plots.length) < 0) return;
    g.pressure = Math.min(2, g.pressure + growth.dailyPressure(g.prosperity));
    while (g.pressure >= 1 && g.sites.length < growth.MAX_SITES) {
      const index = growth.nextPlot(g, plots.length);
      if (index < 0) break;
      g.pressure -= 1;
      this.startSite(index);
    }
  }

  private startSite(index: number): void {
    const s = this.state;
    const plot = this.world.plots![index];
    const kind = growth.kindOf(plot.variant);
    growth.startSite(s.growth, index, plot.variant, TICKS_PER_HOUR);
    // Zwei Zimmerleute aus der Stadt kommen bei Tag zur Baustelle
    const doors = this.world.houses.map((h, i) => (h.variant === 'scheune' ? -1 : this.nav.doors[i])).filter((d) => d >= 0);
    this.nav.plotSpots[index].forEach((spot, i) => {
      const home = doors[Math.floor(this.random() * doors.length)];
      const name = MEN[(s.nextId + i * 7) % MEN.length];
      this.addAgent({ role: 'zimmermann', name, home, slot: spot, site: index });
    });
    const place = plot.place ?? 'in der Stadt';
    this.log(`${place[0].toUpperCase()}${place.slice(1)} beginnen Zimmerleute ${kind.feminine ? 'eine' : 'ein'} ${kind.name}. Köpenick zieht neue Leute an.`, 'gut');
  }

  private finishSite(site: growth.Site): void {
    const s = this.state;
    const g = s.growth;
    const plot = this.world.plots![site.plot];
    const kind = growth.kindOf(plot.variant);
    g.sites = g.sites.filter((x) => x !== site);
    g.built.push(site.plot);
    g.inhabitants += kind.household;
    s.economy.town = growth.townFactor(g);
    // Die Familie zieht ein; ein oder zwei von ihnen sieht man auf der Gasse
    const door = this.nav.plotDoors[site.plot];
    const visible = kind.household >= 6 ? 2 : kind.household > 0 ? 1 : 0;
    for (let i = 0; i < visible; i++) {
      this.addAgent({
        role: 'buerger', home: door, female: i === 1 || this.random() < 0.5,
        wake: 4.8 + this.random() * 2.2, bed: 19.5 + this.random() * 3,
      });
    }
    const family = FAMILIES[Math.floor(this.random() * FAMILIES.length)];
    const place = plot.place ?? 'in der Stadt';
    const home = kind.feminine ? `ihre neue ${kind.name}` : `ihr neues ${kind.name}`;
    this.log(`Richtfest ${place}! Familie ${family} zieht in ${home}. Köpenick zählt jetzt ${g.inhabitants} Einwohner.`, 'gut');
  }

  private updateSiteBuilder(agent: Agent, hours: number): void {
    const site = this.state.growth.sites.find((x) => x.plot === agent.site);
    if (site && isWorkTime(hours) && !growth.lacking(site)) {
      if (agent.node !== agent.slot) this.go(agent, agent.slot);
      else agent.act = 'arbeitet';
    } else {
      agent.act = 'steht';
      if (!agent.inside && agent.node !== agent.home) this.go(agent, agent.home);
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
    this.addCouncillors();
  }

  /** Die Bürger der Stadtpolitik wohnen in den Häusern nahe am Markt. */
  private addCouncillors(): void {
    const { nav, world } = this;
    const doors = world.houses
      .map((house, i) => ({ door: nav.doors[i], far: Math.hypot(house.x - world.market.x, house.z - world.market.z), barn: house.variant === 'scheune' }))
      .filter((h) => !h.barn)
      .sort((a, b) => a.far - b.far)
      .slice(0, 24);
    for (const person of PERSONS) {
      if (this.state.agents.some((a) => a.person === person.id)) continue;
      const [home] = doors.splice(Math.floor(this.random() * doors.length), 1);
      this.addAgent({
        role: 'ratsherr', name: person.name, person: person.id, home: home.door,
        wake: 5.6 + this.random() * 1.2, bed: 20.5 + this.random() * 1.5,
      });
    }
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
    if (agent.role !== 'buerger' && agent.role !== 'haendler' && agent.role !== 'ratsherr') return;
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
    // Ratssitzung: Wer abstimmt oder sich bewirbt, versammelt sich vor dem Rathaus
    if (agent.role === 'ratsherr' && this.inSession(agent, hours)) {
      const spots = this.rathausSpots;
      const spot = spots[PERSONS.findIndex((p) => p.id === agent.person) % spots.length];
      if (agent.node !== spot) this.go(agent, spot);
      else {
        agent.heading = Math.atan2(this.world.rathaus.x - this.nav.x[spot], this.world.rathaus.z - this.nav.z[spot]);
        agent.until = this.state.tick + this.ticksUntil(SESSION_END);
      }
      return;
    }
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
    if (this.assigned(order)) return 'vergeben';
    // Material, auf das ein Auftrag weiter oben im Buch wartet, bleibt für ihn liegen
    const reserved = this.reservedBefore(order);
    const inputs = Object.entries(recipe.inputs) as [GoodId, number][];
    if (inputs.some(([good, n]) => s.storage[good] - (reserved[good] ?? 0) < n)) return 'material';
    const after = this.storageWeight - weightOf(recipe.inputs) + GOOD[recipe.output].weight * recipe.amount;
    return after > this.storageCapacity ? 'lager' : null;
  }

  /** ob alle Stücke des Auftrags schon gefertigt oder in Arbeit sind */
  private assigned(order: Order): boolean {
    const running = this.state.agents.filter((a) => a.job?.order === order.id).length;
    return order.total > 0 && order.done + running >= order.total;
  }

  /**
   * Material, das Aufträge vor diesem im Buch brauchen, aber noch nicht beisammen haben.
   * Ohne diese Rücklage käme ein Tisch (fünf Bretter) nie zustande, solange darunter
   * Schemel stehen: Sie nähmen die Bretter, sobald zwei da sind. Ein Auftrag, der selbst
   * liefert, worauf der obere wartet, wird davon nicht aufgehalten.
   */
  private reservedBefore(order: Order): Partial<Record<GoodId, number>> {
    const s = this.state;
    const reserved: Partial<Record<GoodId, number>> = {};
    const output = RECIPE[order.recipe].output;
    for (const earlier of s.orders) {
      if (earlier === order) break;
      const recipe = RECIPE[earlier.recipe];
      if (!this.unlocked(recipe.id) || this.assigned(earlier) || output in recipe.inputs) continue;
      const inputs = Object.entries(recipe.inputs) as [GoodId, number][];
      if (inputs.every(([good, n]) => s.storage[good] >= n)) continue; // kann beginnen, wartet nur auf eine freie Hand
      for (const [good, n] of inputs) reserved[good] = (reserved[good] ?? 0) + n;
    }
    return reserved;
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
    // Ab dem Marktmeister steht dein Knecht am besten Platz des Marktes
    if (this.tier >= 2) income = Math.round(income * MARKET_BONUS);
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

  // ------------------------------------------------------------ Rathaus

  get council(): PoliticsState {
    return this.state.politics;
  }

  /** Sitz, den du gerade innehast (Index), oder -1 */
  get seatIndex(): number {
    return this.state.politics.seats.findIndex((seat) => seat.holder === PLAYER);
  }

  /** Dein Amt oder null */
  get office(): politics.Office | null {
    const i = this.seatIndex;
    return i < 0 ? null : OFFICE[this.state.politics.seats[i].office];
  }

  /** Stufe deines Amts, 0 ohne Amt */
  get tier(): number {
    return this.office?.tier ?? 0;
  }

  person(id: string): PersonState {
    return this.state.politics.persons.find((p) => p.id === id)!;
  }

  /** Amt, das eine Person gerade bekleidet, oder null */
  officeOf(id: string): politics.Office | null {
    const seat = this.state.politics.seats.find((s) => s.holder === id);
    return seat ? OFFICE[seat.office] : null;
  }

  /** Name für Chronik und Fenster */
  nameOf(id: string): string {
    return id === PLAYER ? 'du' : PERSON[id]?.name ?? id;
  }

  /** Marktknoten vor dem Portal des Rathauses, nächste zuerst */
  get rathausSpots(): number[] {
    if (!this.spots) {
      const { rathaus } = this.world;
      const x = rathaus.x + rathaus.w / 2 + 2.5;
      const z = rathaus.z;
      this.spots = this.nav.marketNodes
        .filter((n) => n !== this.nav.cartMarket && !this.nav.stallFront.includes(n))
        .sort((a, b) => Math.hypot(this.nav.x[a] - x, this.nav.z[a] - z) - Math.hypot(this.nav.x[b] - x, this.nav.z[b] - z))
        .slice(0, 9);
    }
    return this.spots;
  }

  /** Sitze, die heute gewählt werden */
  get electionsToday(): number[] {
    const day = this.day;
    return this.state.politics.seats.map((seat, i) => (seat.election === day ? i : -1)).filter((i) => i >= 0);
  }

  /** true: Die Person gehört heute in die Ratssitzung (ab acht Uhr auf dem Weg, bis elf Uhr) */
  private inSession(agent: Agent, hours: number): boolean {
    if (!agent.person || hours < SESSION_CALL || hours >= SESSION_END) return false;
    const p = this.state.politics;
    const today = this.electionsToday;
    if (today.length === 0) return false;
    if (politics.voters(p).includes(agent.person)) return true;
    return today.some((i) => politics.candidates(p, p.seats[i], this.day).includes(agent.person!));
  }

  /** Vor und während der Sitzung: Wer hingehört und nicht dort ist, macht sich auf den Weg. */
  private summonCouncil(hours: number): void {
    if (this.electionsToday.length === 0) return;
    const spots = this.rathausSpots;
    for (const agent of this.state.agents) {
      if (agent.role !== 'ratsherr' || agent.route || !this.inSession(agent, hours)) continue;
      if (agent.node !== spots[PERSONS.findIndex((p) => p.id === agent.person) % spots.length]) agent.until = this.state.tick;
    }
  }

  /**
   * Meldet die Ausschreibung von Ämtern: morgens die, deren Wahl in NOTICE_DAYS
   * Tagen ist; mit within (Spielbeginn, neuer Rat) alle, deren Wahl höchstens
   * so viele Tage entfernt ist.
   */
  private announceElections(within = -1): void {
    const p = this.state.politics;
    for (const seat of p.seats) {
      const left = seat.election - this.day;
      if (within < 0 ? left === NOTICE_DAYS : left >= 0 && left <= within) {
        this.log(`Der Rat schreibt das Amt ${genitive(seat.office)} aus. Gewählt wird am ${dateOf(seat.election).replace(/ \d+$/, '')} um ${ELECTION_HOUR} Uhr im Rathaus.`, 'neutral');
      }
    }
  }

  /** Warum du dich nicht um den Sitz bewerben kannst; null, wenn es geht. */
  canApply(index: number): string | null {
    const p = this.state.politics;
    const seat = p.seats[index];
    if (!seat) return 'Diesen Sitz gibt es nicht.';
    const office = OFFICE[seat.office];
    if (seat.holder === PLAYER) return 'Du hast dieses Amt inne und stellst dich zur Wiederwahl.';
    if (seat.applied) return 'Deine Bewerbung liegt dem Rat vor.';
    if (p.seats.some((s) => s.applied)) return 'Du hast dich schon um ein anderes Amt beworben.';
    if (this.day < p.ban) return `Dir ist jedes Amt verboten, noch ${p.ban - this.day} Tage.`;
    const left = seat.election - this.day;
    if (left > NOTICE_DAYS) return `Das Amt wird erst ${NOTICE_DAYS} Tage vor der Wahl ausgeschrieben.`;
    if (left < 0 || (left === 0 && this.hours >= ELECTION_HOUR)) return 'Die Wahl ist schon vorbei.';
    if (office.tier > p.highest + 1) {
      const below = politics.OFFICES.find((o) => o.tier === office.tier - 1)!;
      return `Erst musst du dich als ${below.name} bewährt haben.`;
    }
    if (this.tier >= office.tier) return 'Du hast schon ein Amt, das so hoch oder höher steht.';
    if (p.reputation < office.minRep) return `Dafür braucht es mehr Ansehen (${office.minRep}, du hast ${Math.floor(p.reputation)}).`;
    if (office.council && !this.sponsor()) return `Für einen Sitz im Rat braucht es einen Fürsprecher: ein Ratsmitglied, das dir wohlgesonnen ist (Gunst ab ${SPONSOR_FAVOUR}).`;
    if (this.state.money < office.fee) return `Die Gebühr von ${office.fee} Groschen fehlt.`;
    return null;
  }

  /** Ratsmitglied, das für dich bürgt, oder null */
  sponsor(): string | null {
    const p = this.state.politics;
    const best = politics.voters(p).filter((v) => v !== PLAYER).map((v) => this.person(v)).sort((a, b) => b.favour - a.favour)[0];
    return best && best.favour >= SPONSOR_FAVOUR ? best.id : null;
  }

  /** Reicht deine Bewerbung ein. Liefert eine Fehlermeldung oder null. */
  apply(index: number): string | null {
    const error = this.canApply(index);
    if (error) return error;
    const seat = this.state.politics.seats[index];
    const office = OFFICE[seat.office];
    seat.applied = true;
    this.book('politik', -office.fee, `Bewerbung als ${office.name}`);
    const sponsor = office.council ? this.sponsor() : null;
    this.log(`Du bewirbst dich als ${office.name}${sponsor ? `, ${PERSON[sponsor].name} bürgt für dich` : ''}. Gewählt wird am ${dateOf(seat.election).replace(/ \d+$/, '')} um ${ELECTION_HOUR} Uhr.`, 'neutral');
    return null;
  }

  /** Zieht die Bewerbung zurück; die Gebühr ist verloren. */
  withdraw(index: number): void {
    const seat = this.state.politics.seats[index];
    if (!seat?.applied) return;
    seat.applied = false;
    this.log(`Du ziehst deine Bewerbung als ${OFFICE[seat.office].name} zurück.`, 'neutral');
  }

  /** Bewerber für einen Sitz bei der nächsten Wahl */
  candidates(index: number): string[] {
    const p = this.state.politics;
    return politics.candidates(p, p.seats[index], this.day);
  }

  /** Wie die Ratsmitglieder gerade stimmen würden */
  forecast(index: number): politics.Leaning[] {
    const p = this.state.politics;
    return politics.forecast(p, p.seats[index], this.day);
  }

  /** Ratssitzung um zehn: alle Wahlen des Tages. */
  private holdElections(): void {
    for (const index of this.electionsToday) this.elect(index);
  }

  private elect(index: number): void {
    const p = this.state.politics;
    const seat = p.seats[index];
    const office = OFFICE[seat.office];
    const day = this.day;
    const list = politics.candidates(p, seat, day);
    const before = seat.holder;
    seat.applied = false;
    seat.election = day + office.term;
    if (list.length === 0) return;

    const votes: Record<string, number> = Object.fromEntries(list.map((c) => [c, 0]));
    for (const voter of politics.voters(p)) {
      if (voter === PLAYER) {
        if (list.includes(PLAYER)) votes[PLAYER]++;
        continue;
      }
      let best = list[0];
      let bestScore = -Infinity;
      for (const c of list) {
        const score = politics.esteem(p, voter, c, before) + (this.random() - 0.5) * 16;
        if (score > bestScore) { best = c; bestScore = score; }
      }
      votes[best]++;
    }
    const standing = (c: string) => (c === PLAYER ? p.reputation : this.person(c).standing) + (c === before ? 0.5 : 0);
    const winner = [...list].sort((a, b) => votes[b] - votes[a] || standing(b) - standing(a))[0];
    p.ballots.push({ day, office: seat.office, votes, winner } satisfies Ballot);
    if (p.ballots.length > 12) p.ballots.shift();

    const tally = [...list].sort((a, b) => votes[b] - votes[a]).map((c) => `${c === PLAYER ? 'du' : PERSON[c].name} ${votes[c]}`).join(', ');
    const title = `Ratssitzung, Wahl ${genitive(seat.office)} (${tally}):`;
    if (winner === PLAYER) {
      const old = this.seatIndex;
      seat.holder = PLAYER;
      if (old >= 0 && old !== index) this.refill(old, 'rückt nach');
      p.highest = Math.max(p.highest, office.tier);
      this.repute(before === PLAYER ? 2 : 5);
      this.log(before === PLAYER ? `${title} Du bleibst ${office.name}.` : `${title} Du bist jetzt ${office.name}! ${office.duty[0].toUpperCase()}${office.duty.slice(1)}.`, 'gut');
      if (before && before !== PLAYER) this.person(before).standing -= 4;
    } else {
      seat.holder = winner;
      if (before === PLAYER) {
        this.log(`${title} Du verlierst dein Amt an ${PERSON[winner].name}.`, 'schlecht');
      } else {
        const lost = list.includes(PLAYER);
        this.log(`${title} ${PERSON[winner].name} ${winner === before ? 'bleibt im Amt' : 'wird gewählt'}.${lost ? ' Deine Bewerbung hatte keinen Erfolg.' : ''}`, lost ? 'schlecht' : 'neutral');
        if (before && before !== winner) this.person(before).standing -= 4;
      }
      this.person(winner).standing += 3;
    }
  }

  /** Besetzt einen frei gewordenen Sitz mit dem angesehensten Bürger ohne Amt. */
  private refill(index: number, verb: string): void {
    const p = this.state.politics;
    const seat = p.seats[index];
    seat.holder = null;
    const next = politics.challengerFor(p, seat, this.day);
    if (next) {
      seat.holder = next;
      this.log(`${PERSON[next].name} ${verb} als ${OFFICE[seat.office].name}.`, 'neutral');
    } else {
      seat.election = this.day + 2;
    }
  }

  /** Abends zahlt die Stadtkasse den Sold aller Amtsträger. */
  private paySalaries(): void {
    const p = this.state.politics;
    for (const seat of p.seats) if (seat.holder) p.treasury -= OFFICE[seat.office].salary;
    const office = this.office;
    if (office) this.book('amt', office.salary, `Sold als ${office.name}`);
  }

  /** Ändert dein Ansehen (0 bis 100). */
  private repute(change: number): void {
    const p = this.state.politics;
    p.reputation = clamp(p.reputation + change, 0, 100);
  }

  /** Morgens um sechs: Stadtkasse, Gunst, Rechnungsprüfung, Wolters Lage, Aufträge, Verfügungen. */
  private cityMorning(): void {
    const s = this.state;
    const p = s.politics;
    const day = this.day;
    // Mehr Einwohner zahlen mehr Schoss
    p.treasury += Math.round(politics.CITY_REVENUE * growth.townFactor(s.growth));

    // Verfügungen laufen aus
    s.economy.edicts = s.economy.edicts.filter((edict) => {
      if (edict.until > day) return true;
      if (edict.id === 'bankrott') this.reopenWolter();
      else {
        const end = EDICT[edict.id]?.end ?? (edict.id === 'marktschau' || edict.id === 'schossstrafe' ? 'Meister Wolter liefert wieder wie gewohnt.' : null);
        if (end) this.log(end, 'markt');
      }
      return false;
    });

    // Gunst und Ansehen der Bürger kehren langsam zu ihrem Grundwert zurück
    for (const person of p.persons) {
      const def = PERSON[person.id];
      person.favour += (def.base - person.favour) * 0.06;
      if (person.away < day) person.standing += (def.standing - person.standing) * 0.05;
    }
    const office = this.office;
    if (office) this.repute(office.tier * 0.5);

    // Rechnungsprüfung: Je größer der Verdacht, desto eher fällt die Lücke auf
    if (office && office.tier >= 4 && p.treasury < 300) {
      p.suspicion = Math.min(100, p.suspicion + 12);
      this.log('Die Stadtkasse ist fast leer – im Rat wird gefragt, wohin das Geld geht.', 'schlecht');
    }
    if (p.taken > 0 && this.random() < (p.suspicion / 100) ** 2 * 0.6) this.caught();
    p.suspicion = Math.max(0, p.suspicion - 3);
    if (p.suspicion === 0) p.taken = 0;

    // Feinde im Rat reden schlecht über dich
    if (p.reputation > 5) {
      for (const voter of politics.voters(p)) {
        if (voter === PLAYER || this.person(voter).favour >= -35 || this.random() >= 0.07) continue;
        this.repute(-3);
        this.log(`${PERSON[voter].name} redet in den Schänken schlecht über dich. Dein Ansehen leidet.`, 'schlecht');
        break;
      }
    }

    this.watchWolter();

    // Aufträge der Stadt
    if (p.contract && p.contract.until < day) {
      this.log(`Der Auftrag der Stadt ist verfallen: ${p.contract.text}. Der Rat ist verstimmt.`, 'schlecht');
      this.repute(-4);
      p.contract = null;
      p.nextContract = day + 2;
    }
    if (!p.contract && office && day >= p.nextContract && p.treasury > 150) this.offerContract(office.tier);

    this.announceElections();
  }

  // ------------------------------------------------------------ Gunst

  /** Was eine Gefälligkeit heute verhindert; null, wenn es geht. */
  courtBlocked(id: string): string | null {
    const person = this.person(id);
    if (!person) return 'Diese Person gibt es nicht.';
    if (person.away >= this.day) return `${PERSON[id].name} ist nicht in der Stadt.`;
    if (person.courted === this.day) return `Mit ${PERSON[id].name} hast du heute schon gesprochen.`;
    return null;
  }

  /** Geld, das ein Geschenk an diese Person kostet */
  giftCost(id: string): number {
    return 15 + 10 * (this.officeOf(id)?.tier ?? 0);
  }

  /** Ein Gespräch: kostet nichts, bringt wenig. */
  talk(id: string): string | null {
    const error = this.courtBlocked(id);
    if (error) return error;
    const person = this.person(id);
    person.courted = this.day;
    const gain = person.favour < 25 ? 3 + Math.round(this.random() * 2) : 1;
    person.favour = clamp(person.favour + gain, -100, 100);
    this.log(`Du plauderst mit ${PERSON[id].name} über den Markt und das Wetter.`, 'neutral');
    return null;
  }

  /** Ein Geldgeschenk – wirkt bei Bestechlichen, kränkt die Ehrlichen und kann ruchbar werden. */
  gift(id: string): string | null {
    const error = this.courtBlocked(id);
    if (error) return error;
    const cost = this.giftCost(id);
    if (this.state.money < cost) return `Für ein Geschenk fehlen ${cost - this.state.money} Groschen.`;
    const person = this.person(id);
    const def = PERSON[id];
    person.courted = this.day;
    if (def.greed < 0.2) {
      person.favour = clamp(person.favour - 8, -100, 100);
      this.repute(-2);
      this.log(`${def.name} weist dein Geld empört zurück. Er ist nicht käuflich – und erzählt es herum.`, 'schlecht');
      return null;
    }
    this.book('politik', -cost, `Geschenk an ${def.name}`);
    person.favour = clamp(person.favour + Math.round(6 + 24 * def.greed), -100, 100);
    if (this.random() < 0.08) {
      this.repute(-5);
      this.log(`Dein Geschenk an ${def.name} wird ruchbar – man spricht von Bestechung.`, 'schlecht');
    } else this.log(`${def.name} nimmt dein Geschenk dankbar an.`, 'gut');
    return null;
  }

  /** Schenkt das Stück aus der Werkstatt, das sich die Person wünscht. */
  present(id: string): string | null {
    const error = this.courtBlocked(id);
    if (error) return error;
    const person = this.person(id);
    const def = PERSON[id];
    const good = GOOD[person.wish];
    if (this.state.storage[person.wish] < 1) return `Im Lager liegt kein Stück ${good.name}.`;
    this.state.storage[person.wish] -= 1;
    person.courted = this.day;
    person.favour = clamp(person.favour + 12 + Math.round(Math.min(18, good.price / 6)), -100, 100);
    const others = def.wishes.filter((w) => w !== person.wish);
    person.wish = others[Math.floor(this.random() * others.length)] ?? person.wish;
    this.log(`Du schenkst ${def.name} ${politics.withArticle(good.id)} aus deiner Werkstatt. Er ist sichtlich erfreut.`, 'gut');
    return null;
  }

  /** Stiftung an das Heilig-Geist-Spital: kauft Ansehen, einmal am Tag. */
  donate(): string | null {
    const p = this.state.politics;
    if (p.donated === this.day) return 'Du hast heute schon gestiftet.';
    if (this.state.money < DONATION) return `Für eine Stiftung fehlen ${DONATION - this.state.money} Groschen.`;
    p.donated = this.day;
    this.book('politik', -DONATION, 'Stiftung an das Spital');
    const gain = p.reputation < 40 ? 3 : p.reputation < 60 ? 2 : 1;
    this.repute(gain);
    this.log(`Du stiftest ${DONATION} Groschen für das Spital. Die Leute sprechen gut von dir.`, 'gut');
    return null;
  }

  // ------------------------------------------------------------ Aufträge der Stadt

  private offerContract(tier: number): void {
    const p = this.state.politics;
    const pools: GoodId[][] = [
      ['bretter', 'schemel', 'holzgeschirr'],
      ['schemel', 'tisch', 'holzgeschirr'],
      ['tisch', 'lehnstuhl', 'truhe', 'bettstatt'],
      ['tisch', 'truhe', 'bettstatt', 'schrank', 'kunstkaestchen'],
      ['lehnstuhl', 'truhe', 'schrank', 'kunstkaestchen', 'chorgestuehl'],
    ];
    const craftable = (id: GoodId) => RECIPES.some((r) => r.output === id && this.unlocked(r.id));
    let pool = pools[tier - 1].filter(craftable);
    if (pool.length === 0) pool = ['bretter', 'schemel', 'tisch'].filter((id) => craftable(id as GoodId)) as GoodId[];
    const kinds = tier >= 3 && pool.length > 1 ? 2 : 1;
    const goods: Partial<Record<GoodId, number>> = {};
    const budget = 50 + 45 * tier;
    for (let k = 0; k < kinds; k++) {
      const [id] = pool.splice(Math.floor(this.random() * pool.length), 1);
      goods[id] = Math.max(1, Math.round(budget / kinds / GOOD[id].price));
    }
    const value = Object.entries(goods).reduce((sum, [id, n]) => sum + GOOD[id as GoodId].price * n!, 0);
    const pay = Math.round(value * (1.15 + 0.1 * tier));
    const purpose = ['für Brunnen und Löschgerät', 'für die Marktbuden', 'für die Ratsstube', 'für die Kämmerei', 'für den Ratssaal'][tier - 1];
    p.contract = { goods, pay, until: this.day + 5, text: `${pieces(goods)} ${purpose}` };
    this.log(`Die Stadt bestellt bei dir: ${p.contract.text}, für ${pay} Groschen. Zu liefern bis zum ${dateOf(this.day + 5).replace(/ \d+$/, '')}.`, 'gut');
  }

  /** Liefert den Auftrag der Stadt aus dem Lager. */
  deliver(): string | null {
    const s = this.state;
    const contract = s.politics.contract;
    if (!contract) return 'Die Stadt hat gerade nichts bei dir bestellt.';
    const missing = GOODS.filter((g) => (contract.goods[g.id] ?? 0) > s.storage[g.id]).map((g) => `${g.name} (${(contract.goods[g.id] ?? 0) - s.storage[g.id]})`);
    if (missing.length > 0) return `Im Lager fehlt noch: ${missing.join(', ')}.`;
    for (const good of GOODS) s.storage[good.id] -= contract.goods[good.id] ?? 0;
    s.politics.treasury -= contract.pay;
    this.book('amt', contract.pay, `Lieferung an die Stadt: ${pieces(contract.goods)}`);
    this.repute(2);
    this.log(`Du lieferst ${contract.text}. Die Stadt zahlt ${contract.pay} Groschen.`, 'gut');
    s.politics.contract = null;
    s.politics.nextContract = this.day + 2;
    return null;
  }

  // ------------------------------------------------------------ Befugnisse

  /** Warum die Befugnis gerade nicht geht; null, wenn sie geht. */
  powerBlocked(id: PowerId): string | null {
    const p = this.state.politics;
    const power = POWER[id];
    if (!power) return 'Diese Befugnis gibt es nicht.';
    if (this.tier < power.tier) {
      const office = politics.OFFICES.find((o) => o.tier === power.tier)!;
      return `Das darf erst ein ${office.name}.`;
    }
    const ready = p.ready[id] ?? 0;
    if (this.day < ready) return ready - this.day === 1 ? 'Erst morgen wieder.' : `Erst in ${ready - this.day} Tagen wieder.`;
    if ((power.cost ?? 0) > this.state.money) return `Dafür fehlen ${(power.cost ?? 0) - this.state.money} Groschen.`;
    if ((id === 'marktschau' || id === 'steuerpruefung') && p.bankrupt !== null) return 'Meister Wolter ist bankrott – da ist nichts mehr zu holen.';
    if (id === 'griff' && p.treasury < GRAB[0]) return 'In der Stadtkasse ist kaum noch etwas.';
    if (id === 'buecher' && p.suspicion === 0) return 'Niemand schöpft Verdacht – da gibt es nichts zu glätten.';
    return null;
  }

  private spend(id: PowerId): void {
    const power = POWER[id];
    this.state.politics.ready[id] = this.day + Math.max(1, power.cooldown);
    if (power.cost) this.book('politik', -power.cost, power.name);
  }

  /** Marktschau: Wolters Ware wird eingezogen, ein paar Tage liefert er weniger. */
  inspect(): string | null {
    const error = this.powerBlocked('marktschau');
    if (error) return error;
    const s = this.state;
    this.spend('marktschau');
    const seized: Amounts = {};
    for (const id of Object.keys(economy.SUPPLIER.wolter.goods) as GoodId[]) {
      const n = Math.floor(s.market[id] * 0.5);
      if (n > 0) seized[id] = n;
      s.market[id] -= n;
    }
    this.edict({ id: 'marktschau', until: this.day + 3, note: 'Marktschau: Wolter liefert weniger', supply: { wolter: 0.6 } });
    s.politics.ruin = Math.min(100, s.politics.ruin + 12);
    this.person('wolter').favour -= 12;
    const what = pieces(seized);
    this.log(`Marktschau: Du findest wackelige Beine und schiefe Zapfen bei Meister Wolter${what ? ` und ziehst ${what} ein` : ''}. Er schäumt vor Wut.`, 'gut');
    this.checkWolter();
    return null;
  }

  /** Bringt einen Beschluss in den Rat; als Bürgermeister erlässt du ihn selbst. */
  propose(edictId: string): string | null {
    const error = this.powerBlocked('antrag');
    if (error) return error;
    const def = EDICT[edictId];
    if (!def) return 'Diesen Beschluss gibt es nicht.';
    const s = this.state;
    const p = s.politics;
    if (s.economy.edicts.some((e) => e.id === def.id)) return `${def.name} gilt schon.`;
    if (p.treasury < def.cost) return `Die Stadtkasse kann ${def.cost} Groschen nicht aufbringen.`;
    this.spend('antrag');
    if (this.tier >= 5) {
      this.repute(-2);
      for (const voter of politics.voters(p)) if (voter !== PLAYER) this.person(voter).favour -= 2;
      this.enact(def);
      this.log(`Kraft deines Amtes erlässt du: ${def.name}. Der Rat murrt, dass er nicht gefragt wurde.`, 'gut');
      return null;
    }
    let yes = 1;
    let no = 0;
    for (const voter of politics.voters(p)) {
      if (voter === PLAYER) continue;
      const score = this.person(voter).favour + (def.bias[voter] ?? 0) + (p.reputation - 40) / 4 + (this.random() - 0.5) * 20;
      if (score > -5) yes++;
      else no++;
    }
    if (yes > no) {
      this.enact(def);
      this.log(`Der Rat stimmt deinem Antrag zu (${yes} zu ${no}): ${def.name}.`, 'gut');
    } else {
      this.repute(-1);
      this.log(`Der Rat lehnt deinen Antrag ab (${yes} zu ${no}): ${def.name}.`, 'schlecht');
    }
    return null;
  }

  private enact(def: EdictDef): void {
    const s = this.state;
    s.politics.treasury -= def.cost;
    this.edict({ id: def.id, until: this.day + def.days, note: def.note, demand: def.demand, supply: def.supply, blocks: def.blocks });
    this.log(def.start, 'markt');
  }

  private edict(edict: economy.Edict): void {
    const eco = this.state.economy;
    eco.edicts = eco.edicts.filter((e) => e.id !== edict.id);
    eco.edicts.push(edict);
  }

  /** Schoßprüfung bei Wolter: eine Strafe in die Stadtkasse und halbe Lieferung. */
  audit(): string | null {
    const error = this.powerBlocked('steuerpruefung');
    if (error) return error;
    const p = this.state.politics;
    this.spend('steuerpruefung');
    p.treasury += 60;
    p.ruin = Math.min(100, p.ruin + 25);
    this.person('wolter').favour -= 20;
    this.edict({ id: 'schossstrafe', until: this.day + 5, note: 'Schoßprüfung: Wolter liefert nur die Hälfte', supply: { wolter: 0.5 } });
    this.log('Schoßprüfung bei Meister Wolter: Er muss 60 Groschen Strafe in die Stadtkasse zahlen und schränkt seine Werkstatt ein.', 'gut');
    this.checkWolter();
    return null;
  }

  /** Griff in die Stadtkasse */
  embezzle(amount: number): string | null {
    const error = this.powerBlocked('griff');
    if (error) return error;
    if (!GRAB.includes(amount)) return 'Diesen Betrag gibt es nicht.';
    const p = this.state.politics;
    const take = Math.min(amount, Math.floor(p.treasury));
    this.spend('griff');
    p.treasury -= take;
    p.taken += take;
    p.suspicion = Math.min(100, p.suspicion + take / 6);
    this.book('stadtkasse', take, 'Aus der Stadtkasse');
    this.log(`${take} Groschen wandern aus der Stadtkasse in deine Tasche.`, 'neutral');
    return null;
  }

  /** Der Stadtschreiber glättet die Bücher. */
  cookBooks(): string | null {
    const error = this.powerBlocked('buecher');
    if (error) return error;
    const p = this.state.politics;
    this.spend('buecher');
    p.suspicion = Math.max(0, p.suspicion - 25);
    this.log('Der Stadtschreiber rückt ein paar Zahlen zurecht. Der Verdacht verfliegt etwas.', 'neutral');
    return null;
  }

  /** Erfolgsaussicht einer Anklage, 0 bis 1 */
  accuseChance(id: string): number {
    const p = this.state.politics;
    const person = this.person(id);
    const evidence = id === 'wolter' && p.ruin >= 50 ? 0.2 : 0;
    return clamp(0.35 + (p.reputation - person.standing) / 150 + PERSON[id].greed * 0.25 + evidence, 0.1, 0.9);
  }

  /** Personen, die sich anklagen lassen: Amtsträger, die in der Stadt sind */
  get accusable(): string[] {
    const p = this.state.politics;
    return p.seats.map((s) => s.holder).filter((h): h is string => h !== null && h !== PLAYER && this.person(h).away < this.day);
  }

  /** Anklage vor dem Rat */
  accuse(id: string): string | null {
    const error = this.powerBlocked('anklage');
    if (error) return error;
    if (!this.accusable.includes(id)) return 'Diese Person bekleidet kein Amt, das sie verlieren könnte.';
    const p = this.state.politics;
    const person = this.person(id);
    const name = PERSON[id].name;
    const chance = this.accuseChance(id);
    this.spend('anklage');
    if (this.random() < chance) {
      const index = p.seats.findIndex((s) => s.holder === id);
      const office = OFFICE[p.seats[index].office];
      person.standing = Math.max(0, person.standing - 25);
      person.away = this.day + 15;
      person.favour = clamp(person.favour - 40, -100, 100);
      p.seats[index].holder = null;
      p.seats[index].election = this.day + 2;
      this.repute(3);
      if (id === 'wolter') p.ruin = Math.min(100, p.ruin + 30);
      this.log(`Die Anklage hat Erfolg: ${name} verliert sein Amt als ${office.name} und muss die Stadt für 15 Tage meiden. Die Nachwahl ist am ${dateOf(this.day + 2).replace(/ \d+$/, '')}.`, 'gut');
      this.checkWolter();
    } else {
      this.repute(-10);
      person.favour = clamp(person.favour - 30, -100, 100);
      for (const voter of politics.voters(p)) if (voter !== PLAYER && voter !== id) this.person(voter).favour -= 5;
      this.log(`Die Anklage gegen ${name} bricht zusammen – die Zeugen widersprechen sich. Der Rat sieht dich schief an.`, 'schlecht');
    }
    return null;
  }

  /** Die Rechnungsprüfung findet die Lücke in der Stadtkasse. */
  private caught(): void {
    const p = this.state.politics;
    const fine = Math.round(p.taken * 1.5);
    p.treasury += p.taken;
    this.book('strafe', -fine, 'Rückzahlung an die Stadtkasse');
    const index = this.seatIndex;
    if (index >= 0) this.refill(index, 'übernimmt dein Amt');
    p.ban = this.day + 20;
    p.suspicion = 0;
    p.taken = 0;
    for (const seat of p.seats) seat.applied = false;
    this.repute(-30);
    for (const person of p.persons) person.favour -= 15;
    this.log(`Die Rechnungsprüfung deckt auf, dass Geld aus der Stadtkasse fehlt – die Spur führt zu dir! Du musst ${fine} Groschen zahlen${index >= 0 ? ', verlierst dein Amt' : ''} und darfst 20 Tage kein Amt bekleiden.`, 'schlecht');
  }

  // ------------------------------------------------------------ Konkurrenz

  /** Täglich: Wie geht es Wolters Werkstatt? Billige Möbel und Druck aus dem Rathaus setzen ihr zu. */
  private watchWolter(): void {
    const p = this.state.politics;
    if (p.bankrupt !== null) return;
    const rates = this.state.economy.rates.wolter;
    const goods = Object.entries(economy.SUPPLIER.wolter.goods) as [GoodId, number][];
    const share = goods.reduce((sum, [id, base]) => sum + (rates[id] ?? base) / base, 0) / goods.length;
    const before = p.ruin;
    p.ruin = clamp(p.ruin - 1.5 + (share < 0.6 ? 2.5 : 0), 0, 100);
    if (before < 50 && p.ruin >= 50) this.log('Meister Wolters Werkstatt steckt in der Klemme – er hat Schulden bei den Holzhändlern.', 'markt');
    this.checkWolter();
  }

  private checkWolter(): void {
    const s = this.state;
    const p = s.politics;
    if (p.bankrupt !== null || p.ruin < 100) return;
    p.bankrupt = this.day;
    const wolter = this.person('wolter');
    wolter.away = this.day + WOLTER_GONE;
    wolter.standing = 15;
    const index = p.seats.findIndex((seat) => seat.holder === 'wolter');
    if (index >= 0) {
      p.seats[index].holder = null;
      p.seats[index].election = this.day + 2;
    }
    this.edict({ id: 'bankrott', until: this.day + WOLTER_GONE, note: 'Wolters Werkstatt steht leer', supply: { wolter: 0 } });
    this.log(`Meister Wolter ist bankrott! Seine Gläubiger pfänden die Werkbänke, die Werkstatt steht leer${index >= 0 ? ', sein Sitz im Rat ist verwaist' : ''}. Möbel macht in Coepenick jetzt nur noch einer: du.`, 'gut');
  }

  /** Nach dem Bankrott fängt Wolter klein wieder an. */
  private reopenWolter(): void {
    const s = this.state;
    const p = s.politics;
    p.bankrupt = null;
    p.ruin = 30;
    const rates = s.economy.rates.wolter;
    for (const [id, base] of Object.entries(economy.SUPPLIER.wolter.goods) as [GoodId, number][]) rates[id] = base * 0.4;
    this.log('Meister Wolter hat Geld geliehen und öffnet seine Werkstatt wieder – kleiner als früher, aber er ist zurück.', 'markt');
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
