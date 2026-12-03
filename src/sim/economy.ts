// Warenwirtschaft der Stadt: Wer liefert Ware an den Markt, wer kauft sie, und
// was Jahreszeit und Stadtgeschehen daran ändern.
//
// Der Markt hat keinen festen Sollbestand. Lieferanten bringen über den Tag
// Ware, die Bürger kaufen sie, und der Preis ergibt sich aus dem Vorrat,
// gemessen an dem, was die Stadt gerade braucht (Bezugsvorrat). Teure Ware
// kaufen die Bürger zögerlicher. Die Lieferanten richten ihre Menge mit
// einigen Tagen Verzug nach dem Preis: Lohnt es sich, bringen sie mehr; drückt
// jemand – etwa deine Werkstatt – den Preis, ziehen sie sich zurück. Das
// macht die Preise lebendig, ohne dass sie davonlaufen.
//
// Alles hier ist reine Rechnung auf JSON-Zustand; den Zufall liefert das Spiel.
import { GOOD, GOODS, emptyStock, type Amounts, type GoodId, type Stock } from './goods.ts';
import * as market from './market.ts';

/** Stunden, die der Markt am Tag offen hat (6 bis 19 Uhr) */
export const MARKET_HOURS = 13;
/** So stark kaufen die Bürger bei hohem Preis weniger */
const DEMAND_ELASTICITY = 1.2;
/** So stark reagieren Lieferanten auf den Preis */
const SUPPLY_ELASTICITY = 1;
/** Anteil der Lücke zur gewünschten Liefermenge, den ein Lieferant je Tag schließt */
const SUPPLY_ADJUST = 0.25;
const SUPPLY_MIN = 0.25;
const SUPPLY_MAX = 2.5;
/** Tage im Preisverlauf */
export const HISTORY_DAYS = 30;

export type SupplierId = 'floesser' | 'holzhauer' | 'schmiede' | 'saegemuehle' | 'wolter' | 'haendler';

export interface Supplier {
  id: SupplierId;
  name: string;
  /** true: mehrere Leute (für das Verb in der Chronik) */
  plural: boolean;
  /** Stück je Tag beim Grundpreis */
  goods: Amounts;
}

export const SUPPLIERS: Supplier[] = [
  { id: 'floesser', name: 'die Flößer von der Dahme', plural: true, goods: { kiefernholz: 24 } },
  { id: 'holzhauer', name: 'die Holzhauer der Köpenicker Heide', plural: true, goods: { eichenholz: 8 } },
  { id: 'schmiede', name: 'die Schmiede am Kietz', plural: false, goods: { eisenbeschlag: 6 } },
  { id: 'saegemuehle', name: 'die Sägemühle an der Wuhle', plural: false, goods: { bretter: 20, eichenbohlen: 2 } },
  { id: 'wolter', name: 'Meister Wolters Tischlerei', plural: false, goods: { schemel: 5.5, tisch: 1.9, truhe: 0.8, bettstatt: 0.3 } },
  { id: 'haendler', name: 'fahrende Händler', plural: true, goods: { holzgeschirr: 8, lehnstuhl: 0.6, kunstkaestchen: 0.15, schrank: 0.15 } },
];
export const SUPPLIER = Object.fromEntries(SUPPLIERS.map((s) => [s.id, s])) as Record<SupplierId, Supplier>;

type Factors = Partial<Record<GoodId, number>>;
type SupplyFactors = Partial<Record<SupplierId, number>>;

interface Influence {
  /** Nachfrage je Ware mal diesem Faktor */
  demand?: Factors;
  /** Liefermenge je Lieferant mal diesem Faktor */
  supply?: SupplyFactors;
}

interface Season extends Influence {
  months: string[];
  note: string;
}

/** Jahreszeiten: wiederkehrend, jedes Jahr gleich */
export const SEASONS: Season[] = [
  { months: ['November', 'Dezember', 'Januar', 'Februar'], note: 'Winter: Brennholz ist gefragt', demand: { kiefernholz: 1.5, bretter: 0.8 } },
  { months: ['Dezember', 'Januar', 'Februar'], note: 'Holzeinschlag im Winterwald', supply: { holzhauer: 1.4 } },
  { months: ['Januar', 'Februar'], note: 'Die Flüsse sind zugefroren, kaum Flöße', supply: { floesser: 0.4 } },
  { months: ['April', 'Mai', 'Juni', 'Juli', 'August'], note: 'Bauzeit: Bretter und Bauholz sind gefragt', demand: { bretter: 1.3, kiefernholz: 1.1, eichenholz: 1.2 } },
  { months: ['Oktober', 'November'], note: 'Hochzeiten nach der Ernte: Brautleute kaufen Hausrat', demand: { truhe: 1.6, bettstatt: 1.6, schrank: 1.4 } },
  { months: ['Dezember'], note: 'Vor dem Christfest werden Geschenke gekauft', demand: { kunstkaestchen: 1.8, holzgeschirr: 1.3 } },
];

const FURNITURE: GoodId[] = ['holzgeschirr', 'schemel', 'tisch', 'lehnstuhl', 'truhe', 'kunstkaestchen', 'bettstatt', 'schrank'];

interface EventDef extends Influence {
  id: string;
  /** Gewicht bei der Auslosung */
  weight: number;
  /** Dauer in Tagen; 0: wirkt nur einmal (Ware kommt auf den Markt) */
  days: [number, number];
  /** nur in diesen Monaten; ohne Angabe ganzjährig */
  months?: string[];
  /** Ware, die sofort auf den Markt kommt */
  stock?: Amounts;
  start: string;
  end?: string;
  /** kurz für die Marktübersicht */
  note: string;
}

export const EVENTS: EventDef[] = [
  {
    id: 'hochwasser', weight: 3, days: [3, 5], months: ['März', 'April', 'Mai', 'Juni'],
    supply: { floesser: 0.2, holzhauer: 0.5 },
    start: 'Hochwasser auf der Spree: Die Flöße bleiben aus, Holz wird knapp.',
    end: 'Das Hochwasser ist abgeflossen, die Flößer kommen wieder.',
    note: 'Hochwasser – kaum Holz von den Flößern',
  },
  {
    id: 'ratshochzeit', weight: 3, days: [2, 4],
    demand: { tisch: 2.5, lehnstuhl: 2.5, holzgeschirr: 3, schemel: 1.6 },
    start: 'Der Rat richtet eine Hochzeit aus: Tische, Stühle und Geschirr sind gefragt.',
    end: 'Die Hochzeitsgäste sind abgereist.',
    note: 'Ratshochzeit – Tische, Stühle und Geschirr gefragt',
  },
  {
    id: 'brand', weight: 1, days: [4, 6],
    demand: { bretter: 2.5, kiefernholz: 1.6, eichenholz: 1.5, schemel: 2, tisch: 2, bettstatt: 2.5, truhe: 1.5 },
    start: 'Feuer in der Vorstadt! Drei Häuser sind niedergebrannt – die Leute brauchen Bauholz und Hausrat.',
    end: 'Die Brandstellen in der Vorstadt sind wieder aufgebaut.',
    note: 'Wiederaufbau nach dem Brand – Bauholz und Hausrat gefragt',
  },
  {
    id: 'eisenhaendler', weight: 2, days: [0, 0], stock: { eisenbeschlag: 24 },
    start: 'Ein Händlerzug aus Frankfurt an der Oder bringt Eisenwaren – Beschläge werden billig.',
    note: 'Händlerzug mit Eisenwaren',
  },
  {
    id: 'moebelhaendler', weight: 2, days: [0, 0], stock: { schemel: 10, tisch: 3, truhe: 3 },
    start: 'Ein fremder Möbelhändler schlägt seinen Stand auf – Schemel, Tische und Truhen werden billig.',
    note: 'Fremder Möbelhändler',
  },
  {
    id: 'schmiedkrank', weight: 2, days: [4, 7], supply: { schmiede: 0.2 },
    start: 'Der Schmied am Kietz liegt mit Fieber danieder. Beschläge werden rar.',
    end: 'Der Schmied steht wieder am Amboss.',
    note: 'Der Schmied ist krank – kaum Beschläge',
  },
  {
    id: 'kapelle', weight: 1, days: [10, 14], demand: { chorgestuehl: 8, kunstkaestchen: 2 },
    start: 'Das Kloster stiftet eine Kapelle und sucht kunstvolles Gestühl.',
    end: 'Das Kloster hat seine Kapelle ausgestattet.',
    note: 'Das Kloster sucht Chorgestühl',
  },
  {
    id: 'jahrmarkt', weight: 2, days: [2, 3], months: ['Juni', 'Juli', 'August', 'September'],
    demand: Object.fromEntries(FURNITURE.map((id) => [id, 1.6])),
    start: 'Jahrmarkt in Köpenick: Käufer aus dem Umland strömen in die Stadt.',
    end: 'Der Jahrmarkt ist vorbei, die Buden werden abgebaut.',
    note: 'Jahrmarkt – Hausrat ist gefragt',
  },
  {
    id: 'burgauftrag', weight: 2, days: [5, 8], supply: { wolter: 0.3 },
    start: 'Meister Wolter arbeitet an einem großen Auftrag der Burg und liefert kaum an den Markt.',
    end: 'Meister Wolter hat den Auftrag der Burg abgeliefert und verkauft wieder am Markt.',
    note: 'Meister Wolter arbeitet für die Burg',
  },
];
const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e])) as Record<string, EventDef>;

/** Wie oft am Morgen etwas Neues geschieht, solange weniger als zwei Ereignisse laufen */
const EVENT_CHANCE = 0.2;
/** So viele Tage nach seinem Beginn kehrt ein Ereignis frühestens wieder */
const EVENT_PAUSE = 20;

export interface Flow {
  /** von Lieferanten gebracht */
  made: Stock;
  /** von Bürgern gekauft */
  used: Stock;
}

export interface EconomyState {
  /** aktuelle Liefermenge je Lieferant und Ware in Stück je Tag (folgt dem Preis) */
  rates: Record<SupplierId, Amounts>;
  /** laufende Ereignisse; until: Tag, an dessen Morgen es endet */
  events: { id: string; until: number }[];
  /** Tag, an dem ein Ereignis zuletzt begann */
  last: Record<string, number>;
  /** Mittelkurs je Ware zum Marktschluss, älteste zuerst */
  history: Record<GoodId, number[]>;
  today: Flow;
  yesterday: Flow;
  /** zuletzt gemeldete Stimmung je Lieferant und Ware: -1 zieht sich zurück, 1 liefert reichlich */
  mood: Record<string, number>;
}

function emptyFlow(): Flow {
  return { made: emptyStock(), used: emptyStock() };
}

export function initialEconomy(): EconomyState {
  return {
    rates: Object.fromEntries(SUPPLIERS.map((s) => [s.id, { ...s.goods }])) as Record<SupplierId, Amounts>,
    events: [],
    last: {},
    history: Object.fromEntries(GOODS.map((g) => [g.id, []])) as unknown as Record<GoodId, number[]>,
    today: emptyFlow(),
    yesterday: emptyFlow(),
    mood: {},
  };
}

function seasons(month: string): Season[] {
  return SEASONS.filter((s) => s.months.includes(month));
}

function influences(eco: EconomyState, month: string): Influence[] {
  return [...seasons(month), ...eco.events.map((e) => EVENT[e.id]).filter((e) => e !== undefined)];
}

/** Nachfrage gegenüber üblich (1) – Jahreszeit und Ereignisse */
export function demandFactor(eco: EconomyState, id: GoodId, month: string): number {
  return influences(eco, month).reduce((f, i) => f * (i.demand?.[id] ?? 1), 1);
}

/** Liefermenge eines Lieferanten gegenüber üblich (1) – Jahreszeit und Ereignisse */
export function supplyFactor(eco: EconomyState, supplier: SupplierId, month: string): number {
  return influences(eco, month).reduce((f, i) => f * (i.supply?.[supplier] ?? 1), 1);
}

/** Vorrat, bei dem gerade der Grundpreis gilt: wächst mit der Nachfrage. */
export function reference(eco: EconomyState, id: GoodId, month: string): number {
  return GOOD[id].target * demandFactor(eco, id, month);
}

/** Stück je Tag, die gerade auf den Markt kommen (mit Jahreszeit und Ereignissen) */
export function supplyOf(eco: EconomyState, id: GoodId, month: string): { total: number; from: { supplier: Supplier; amount: number }[] } {
  const from = SUPPLIERS.filter((s) => s.goods[id] !== undefined)
    .map((supplier) => ({ supplier, amount: (eco.rates[supplier.id][id] ?? 0) * supplyFactor(eco, supplier.id, month) }));
  return { total: from.reduce((sum, f) => sum + f.amount, 0), from };
}

/** Stück je Tag, die die Bürger beim jetzigen Preis kaufen würden */
export function demandOf(stock: Stock, eco: EconomyState, id: GoodId, month: string): number {
  const good = GOOD[id];
  const price = market.midPrice(stock, id, reference(eco, id, month));
  return good.demand * demandFactor(eco, id, month) * (good.price / price) ** DEMAND_ELASTICITY;
}

/** Eine Marktstunde: Lieferanten bringen Ware, Bürger kaufen. */
export function marketHour(stock: Stock, eco: EconomyState, month: string): void {
  for (const good of GOODS) {
    const id = good.id;
    const made = supplyOf(eco, id, month).total / MARKET_HOURS;
    const used = Math.min(stock[id] + made, demandOf(stock, eco, id, month) / MARKET_HOURS);
    stock[id] = Math.max(0, stock[id] + made - used);
    eco.today.made[id] += made;
    eco.today.used[id] += used;
  }
}

/**
 * Marktschluss: Kurs in den Verlauf, Lieferanten passen ihre Menge an.
 * Liefert Meldungen für die Chronik, wenn ein Lieferant merklich umsteuert.
 */
export function marketClose(stock: Stock, eco: EconomyState, month: string): string[] {
  const news: string[] = [];
  for (const good of GOODS) {
    const history = eco.history[good.id];
    history.push(Math.round(market.midPrice(stock, good.id, reference(eco, good.id, month)) * 10) / 10);
    if (history.length > HISTORY_DAYS) history.shift();
  }
  for (const supplier of SUPPLIERS) {
    for (const good of GOODS) {
      const base = supplier.goods[good.id];
      if (base === undefined) continue;
      const ratio = market.midPrice(stock, good.id, reference(eco, good.id, month)) / good.price;
      const wanted = base * Math.min(SUPPLY_MAX, Math.max(SUPPLY_MIN, ratio ** SUPPLY_ELASTICITY));
      const rates = eco.rates[supplier.id];
      rates[good.id] = (rates[good.id] ?? base) + (wanted - (rates[good.id] ?? base)) * SUPPLY_ADJUST;

      // Stimmung mit Abstand zwischen Ein- und Ausschalten, damit die Chronik nicht flattert.
      // Die fahrenden Händler kommen und gehen ohnehin, über sie berichtet niemand.
      const share = rates[good.id]! / base;
      const key = `${supplier.id}:${good.id}`;
      const mood = eco.mood[key] ?? 0;
      const next = share < 0.5 ? -1 : share > 1.8 ? 1 : (mood === -1 && share < 0.7) || (mood === 1 && share > 1.4) ? mood : 0;
      if (next !== mood && supplier.id !== 'haendler') {
        const who = supplier.name[0].toUpperCase() + supplier.name.slice(1);
        const verb = supplier.plural ? 'bringen' : 'bringt';
        if (next === -1) news.push(`${who} ${verb} kaum noch ${good.name} – der Preis lohnt sich nicht.`);
        if (next === 1) news.push(`${who} ${verb} mehr ${good.name}, der gute Preis lockt.`);
      }
      eco.mood[key] = next;
    }
  }
  eco.yesterday = eco.today;
  eco.today = emptyFlow();
  return news;
}

/**
 * Marktbeginn: Ereignisse enden oder beginnen. random liefert Zahlen in [0, 1).
 * Liefert Meldungen für die Chronik.
 */
export function marketMorning(stock: Stock, eco: EconomyState, day: number, month: string, random: () => number): string[] {
  const news: string[] = [];
  eco.events = eco.events.filter((e) => {
    if (e.until > day) return true;
    const end = EVENT[e.id]?.end;
    if (end) news.push(end);
    return false;
  });
  if (eco.events.length < 2 && random() < EVENT_CHANCE) {
    const open = EVENTS.filter((e) => (!e.months || e.months.includes(month))
      && !eco.events.some((r) => r.id === e.id) && day - (eco.last[e.id] ?? -Infinity) >= EVENT_PAUSE);
    let pick = random() * open.reduce((sum, e) => sum + e.weight, 0);
    const event = open.find((e) => (pick -= e.weight) < 0);
    if (event) {
      const [min, max] = event.days;
      const days = min + Math.floor(random() * (max - min + 1));
      if (days > 0) eco.events.push({ id: event.id, until: day + days });
      eco.last[event.id] = day;
      for (const good of GOODS) stock[good.id] += event.stock?.[good.id] ?? 0;
      news.push(event.start);
    }
  }
  return news;
}

/** Marktbericht: was seit gestern am stärksten teurer und billiger wurde; null, wenn es ruhig ist. */
export function report(eco: EconomyState): string | null {
  const moves = GOODS.map((good) => {
    const h = eco.history[good.id];
    if (h.length < 2) return null;
    const before = h[h.length - 2];
    const now = h[h.length - 1];
    return { good, before, now, change: now / before - 1 };
  }).filter((m) => m !== null && Math.abs(m.change) >= 0.1 && Math.round(m.before) !== Math.round(m.now));
  if (moves.length === 0) return null;
  const up = moves.filter((m) => m!.change > 0).sort((a, b) => b!.change - a!.change)[0];
  const down = moves.filter((m) => m!.change < 0).sort((a, b) => a!.change - b!.change)[0];
  const parts = [
    up && `${up.good.name} steigt (${Math.round(up.before)} → ${Math.round(up.now)} Gr.)`,
    down && `${down.good.name} fällt (${Math.round(down.before)} → ${Math.round(down.now)} Gr.)`,
  ].filter(Boolean);
  return `Marktbericht: ${parts.join(', ')}.`;
}

/** Was gerade auf den Markt wirkt – für die Marktübersicht. */
export function notes(eco: EconomyState, day: number, month: string): { text: string; days: number | null }[] {
  return [
    ...eco.events.map((e) => ({ text: EVENT[e.id]?.note ?? e.id, days: e.until - day })),
    ...seasons(month).map((s) => ({ text: s.note, days: null })),
  ];
}

/** Gründe, aus denen Nachfrage oder Angebot einer Ware gerade vom Üblichen abweichen. */
export function reasons(eco: EconomyState, id: GoodId, month: string): string[] {
  const out: string[] = [];
  const supplying = SUPPLIERS.filter((s) => s.goods[id] !== undefined).map((s) => s.id);
  for (const season of seasons(month)) {
    if (season.demand?.[id] !== undefined || supplying.some((s) => season.supply?.[s] !== undefined)) out.push(season.note);
  }
  for (const running of eco.events) {
    const event = EVENT[running.id];
    if (event && (event.demand?.[id] !== undefined || supplying.some((s) => event.supply?.[s] !== undefined))) out.push(event.note);
  }
  return out;
}
