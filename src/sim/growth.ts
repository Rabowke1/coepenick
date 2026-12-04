// Wachstum der Stadt. Geht es Köpenick gut – volle Marktstände, Geld in der
// Stadtkasse, keine Not –, ziehen Leute zu. Zimmerleute bebauen dann die
// Bauplätze an der Neuen Gasse und in den Lücken der alten Gassen, eins nach
// dem anderen. Jedes fertige Haus bringt eine Familie: mehr Einwohner kaufen
// mehr, die Nachfrage am Markt und im Laden steigt. Das Bauholz kommt vom
// Markt – ein Bauboom treibt den Preis der Bretter.
//
// Reine Rechnung ohne Zufall; Game (game.ts) ruft die Schritte auf.
import { GOOD, GOODS, type Amounts, type GoodId, type Stock } from './goods.ts';

/** Einwohner zu Spielbeginn; die Nachfrage der Ausgangslage gilt für sie */
export const BASE_INHABITANTS = 640;
/** so viele Häuser werden höchstens zugleich gebaut */
export const MAX_SITES = 2;
/** Arbeitsstunden an einem Bautag (Schichten 6–12 und 13–18 Uhr) */
export const WORK_HOURS_PER_DAY = 11;
/** Anteil des Marktvorrats, den eine Baustelle in einer Marktstunde höchstens aufkauft */
const BUY_SHARE = 0.35;

export interface HouseKind {
  name: string;
  /** Geschlecht des Hausnamens für die Chronik: ein/eine, neues/neue */
  feminine?: boolean;
  /** Leute im Haus (Einwohner), davon sieht man ein oder zwei auf der Gasse */
  household: number;
  /** Bauzeit in Arbeitstagen */
  days: number;
  /** Baustoff vom Markt */
  material: Amounts;
}

export const HOUSE_KIND: Record<string, HouseKind> = {
  kate: { name: 'Kate', feminine: true, household: 4, days: 1.2, material: { bretter: 10, kiefernholz: 6 } },
  handwerkerhaus: { name: 'Handwerkerhaus', household: 6, days: 1.8, material: { bretter: 16, kiefernholz: 10, eisenbeschlag: 1 } },
  fachwerkhaus: { name: 'Fachwerkhaus', household: 6, days: 2, material: { bretter: 18, kiefernholz: 12, eisenbeschlag: 2 } },
  traufenhaus: { name: 'Traufenhaus', household: 7, days: 2.2, material: { bretter: 22, kiefernholz: 14, eisenbeschlag: 2 } },
  buergerhaus: { name: 'Bürgerhaus', household: 9, days: 3, material: { bretter: 30, kiefernholz: 16, eichenholz: 4, eisenbeschlag: 3 } },
  scheune: { name: 'Scheune', feminine: true, household: 0, days: 1, material: { bretter: 12, kiefernholz: 8 } },
};

export function kindOf(variant: string): HouseKind {
  return HOUSE_KIND[variant] ?? HOUSE_KIND.fachwerkhaus;
}

/** Ein Haus im Bau */
export interface Site {
  /** Index des Bauplatzes (world.plots) */
  plot: number;
  /** geleistete Arbeit in Zeitschritten */
  progress: number;
  need: number;
  /** Baustoff, der noch vom Markt kommen muss */
  missing: Amounts;
  /** schon gemeldet, dass Baustoff fehlt */
  reported?: boolean;
}

export interface GrowthState {
  inhabitants: number;
  /** Wohlstand 0..100, geglättet über die Tage */
  prosperity: number;
  /** Zuzug, der sich ansammelt; bei 1 beginnt ein neues Haus */
  pressure: number;
  /** fertige Bauplätze in der Reihenfolge ihrer Vollendung */
  built: number[];
  sites: Site[];
}

export function initialGrowth(): GrowthState {
  return { inhabitants: BASE_INHABITANTS, prosperity: 55, pressure: 0.55, built: [], sites: [] };
}

/** Größe der Stadt gegenüber dem Beginn: Faktor auf Nachfrage und Kundschaft */
export function townFactor(growth: GrowthState): number {
  return growth.inhabitants / BASE_INHABITANTS;
}

export interface Conditions {
  /** Marktvorrat und der Vorrat, bei dem der Grundpreis gilt, je Ware */
  stock: Stock;
  reference: (id: GoodId) => number;
  treasury: number;
  /** laufende Marktereignisse (Ids) */
  events: string[];
  /** Ausbaustufe der Tischlerei des Spielers (1–3) */
  workshopLevel: number;
}

/** Wirkung laufender Ereignisse auf den Wohlstand */
const EVENT_MOOD: Record<string, number> = { brand: -18, hochwasser: -12, schmiedkrank: -4, jahrmarkt: 8, ratshochzeit: 4, kapelle: 3 };

/** Wohlstand, auf den die Stadt heute zustrebt, mit seinen Bestandteilen */
export function prosperityTarget(c: Conditions): { target: number; supply: number; treasury: number; events: number } {
  // Versorgung: wie voll die Stände im Vergleich zum Üblichen sind
  let supply = 0;
  for (const good of GOODS) supply += Math.min(1, c.stock[good.id] / Math.max(0.1, c.reference(good.id)));
  supply /= GOODS.length;
  const treasury = Math.min(1, Math.max(0, c.treasury) / 2000);
  const events = c.events.reduce((sum, id) => sum + (EVENT_MOOD[id] ?? 0), 0);
  const target = Math.max(0, Math.min(100, 20 + 45 * supply + 22 * treasury + 3 * c.workshopLevel + events));
  return { target, supply, treasury, events };
}

/** Zuzug je Tag bei diesem Wohlstand: ab etwa 60 fast ein Haus am Tag, unter 25 kaum etwas */
export function dailyPressure(prosperity: number): number {
  return Math.max(0.03, 0.2 + ((prosperity - 30) / 70) * 0.85);
}

/** Nächster freier Bauplatz (sie werden der Reihe nach bebaut) oder -1 */
export function nextPlot(growth: GrowthState, plots: number): number {
  for (let i = 0; i < plots; i++) {
    if (!growth.built.includes(i) && !growth.sites.some((s) => s.plot === i)) return i;
  }
  return -1;
}

export function startSite(growth: GrowthState, plot: number, variant: string, ticksPerHour: number): Site {
  const kind = kindOf(variant);
  const site: Site = {
    plot, progress: 0,
    need: Math.round(kind.days * WORK_HOURS_PER_DAY * ticksPerHour),
    missing: { ...kind.material },
  };
  growth.sites.push(site);
  return site;
}

/** true, solange der Baustelle noch Baustoff fehlt */
export function lacking(site: Site): boolean {
  return Object.values(site.missing).some((n) => (n ?? 0) > 1e-6);
}

/**
 * Eine Marktstunde: Die Baustellen kaufen Baustoff vom Markt, jede höchstens
 * einen Teil des Vorrats. Liefert die gekauften Mengen (für die Marktbilanz).
 */
export function buyMaterial(growth: GrowthState, stock: Stock): Amounts {
  const bought: Amounts = {};
  for (const site of growth.sites) {
    for (const id of Object.keys(site.missing) as GoodId[]) {
      const want = site.missing[id] ?? 0;
      if (want <= 1e-6 || !GOOD[id]) continue;
      const take = Math.min(want, stock[id] * BUY_SHARE);
      if (take <= 0) continue;
      stock[id] -= take;
      site.missing[id] = want - take < 0.05 ? 0 : want - take;
      bought[id] = (bought[id] ?? 0) + take;
    }
  }
  return bought;
}

/** Was der Baustelle noch fehlt, lesbar: „12 Bretter, 3 Kiefernholz“ */
export function missingText(site: Site): string {
  return (Object.entries(site.missing) as [GoodId, number][])
    .filter(([, n]) => n > 0.5)
    .map(([id, n]) => `${Math.ceil(n)} ${GOOD[id].name}`)
    .join(', ');
}
