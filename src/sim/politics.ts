// Ämter und Rat der Stadt: wer welches Amt bekleidet, wer wählt, wie die
// Ratsherren zu dir stehen und was ein Amt erlaubt.
//
// Die Ämter bilden eine Leiter vom Brunnenmeister bis zum Bürgermeister. Wer
// sich bewirbt, braucht Ansehen, Erfahrung im Amt darunter und eine Gebühr;
// ab dem Ratsherrn auch einen Fürsprecher im Rat. Gewählt wird in der
// Ratssitzung um zehn Uhr: Jedes Ratsmitglied stimmt für den Bewerber, den es
// am meisten schätzt. Wie sehr es dich schätzt (Gunst), lässt sich mit
// Gesprächen, Geschenken und Bestechung bewegen.
//
// Hier stehen nur Festwerte und reine Rechnungen; die Abläufe (Wahl, Sold,
// Befugnisse) führt das Spiel aus (game.ts).
import { GOOD, type GoodId } from './goods.ts';
import type { SupplierId } from './economy.ts';

export type OfficeId = 'brunnenmeister' | 'marktmeister' | 'ratsherr' | 'kaemmerer' | 'buergermeister';

export interface Office {
  id: OfficeId;
  name: string;
  /** Stufe auf der Ämterleiter, 1 bis 5 */
  tier: number;
  seats: number;
  /** nötiges Ansehen für eine Bewerbung */
  minRep: number;
  /** Bewerbungsgebühr in Groschen */
  fee: number;
  /** Sold am Tag */
  salary: number;
  /** Amtszeit in Tagen */
  term: number;
  /** Ratsmitglieder wählen die Ämter und stimmen über Anträge ab */
  council: boolean;
  duty: string;
}

export const OFFICES: Office[] = [
  { id: 'brunnenmeister', name: 'Brunnenmeister', tier: 1, seats: 1, minRep: 5, fee: 15, salary: 3, term: 10, council: false,
    duty: 'wacht über Brunnen, Feuereimer und Löschhaken der Stadt' },
  { id: 'marktmeister', name: 'Marktmeister', tier: 2, seats: 1, minRep: 20, fee: 50, salary: 6, term: 12, council: false,
    duty: 'prüft Maß, Gewicht und Ware am Markt und weist die Stände zu' },
  { id: 'ratsherr', name: 'Ratsherr', tier: 3, seats: 3, minRep: 35, fee: 120, salary: 10, term: 14, council: true,
    duty: 'sitzt im Rat, wählt die Ämter und stimmt über Beschlüsse ab' },
  { id: 'kaemmerer', name: 'Kämmerer', tier: 4, seats: 1, minRep: 50, fee: 220, salary: 15, term: 14, council: true,
    duty: 'führt die Stadtkasse und treibt Schoß und Strafen ein' },
  { id: 'buergermeister', name: 'Bürgermeister', tier: 5, seats: 1, minRep: 65, fee: 400, salary: 22, term: 16, council: true,
    duty: 'führt den Rat, spricht Recht in Bürgersachen und vertritt die Stadt' },
];
export const OFFICE = Object.fromEntries(OFFICES.map((o) => [o.id, o])) as Record<OfficeId, Office>;

/** Bürger, die in der Stadtpolitik mitspielen */
export interface PersonDef {
  id: string;
  name: string;
  trade: string;
  /** 0: unbestechlich … 1: nimmt alles */
  greed: number;
  /** Gunst dir gegenüber, auf die sie mit der Zeit zurückfällt */
  base: number;
  /** Ansehen in der Stadt, auf das es mit der Zeit zurückfällt */
  standing: number;
  /** wofür man ihn mit einem Stück aus der Werkstatt gewinnt */
  wishes: GoodId[];
}

export const PERSONS: PersonDef[] = [
  { id: 'brasche', name: 'Henning Brasche', trade: 'Fischhändler', greed: 0.45, base: 5, standing: 72, wishes: ['lehnstuhl', 'truhe', 'kunstkaestchen'] },
  { id: 'grote', name: 'Tideke Grote', trade: 'Brauer', greed: 0.8, base: 0, standing: 62, wishes: ['tisch', 'schemel', 'truhe'] },
  { id: 'wolter', name: 'Hans Wolter', trade: 'Tischlermeister', greed: 0.3, base: -25, standing: 52, wishes: ['kunstkaestchen', 'chorgestuehl'] },
  { id: 'schulte', name: 'Jacob Schulte', trade: 'Gerbermeister', greed: 0.6, base: 5, standing: 48, wishes: ['truhe', 'bettstatt', 'schrank'] },
  { id: 'lindow', name: 'Mertin Lindow', trade: 'Gewandschneider', greed: 0.1, base: 0, standing: 55, wishes: ['schrank', 'lehnstuhl', 'kunstkaestchen'] },
  { id: 'rabe', name: 'Kunz Rabe', trade: 'Krämer', greed: 0.7, base: 8, standing: 36, wishes: ['holzgeschirr', 'tisch', 'truhe'] },
  { id: 'pape', name: 'Wilke Pape', trade: 'Böttcher', greed: 0.5, base: 10, standing: 24, wishes: ['schemel', 'holzgeschirr', 'bettstatt'] },
  { id: 'mollner', name: 'Gerke Mollner', trade: 'Bäckermeister', greed: 0.55, base: 6, standing: 30, wishes: ['tisch', 'lehnstuhl', 'holzgeschirr'] },
  { id: 'vos', name: 'Ludeke Vos', trade: 'Schmied am Kietz', greed: 0.35, base: 4, standing: 33, wishes: ['bettstatt', 'truhe', 'schemel'] },
];
export const PERSON = Object.fromEntries(PERSONS.map((p) => [p.id, p])) as Record<string, PersonDef>;
const ARTICLES: Partial<Record<GoodId, string>> = {
  schemel: 'einen', tisch: 'einen', lehnstuhl: 'einen', schrank: 'einen',
  truhe: 'eine', bettstatt: 'eine', kunstkaestchen: 'ein', chorgestuehl: 'ein',
};

/** Ware mit unbestimmtem Artikel im Akkusativ: „eine Truhe", „Holzgeschirr" */
export function withArticle(id: GoodId): string {
  const name = GOOD[id].name;
  return ARTICLES[id] ? `${ARTICLES[id]} ${name}` : name;
}

/** So heißt der Spieler in Sitzen und Stimmzetteln */
export const PLAYER = 'du';

/** Wer zu Spielbeginn welches Amt hat, in der Reihenfolge der Sitze */
const START_HOLDERS = ['pape', 'rabe', 'wolter', 'schulte', 'lindow', 'grote', 'brasche'];
/** Tag der ersten Wahl je Sitz: über die ersten Wochen verteilt */
const FIRST_ELECTION = [2, 4, 6, 9, 13, 11, 16];

export interface Seat {
  office: OfficeId;
  /** Personen-Id, PLAYER oder null (verwaist bis zur Nachwahl) */
  holder: string | null;
  /** Tag der nächsten Wahl (um zehn Uhr) */
  election: number;
  /** true: Du hast dich um diesen Sitz beworben */
  applied: boolean;
}

export interface PersonState {
  id: string;
  /** Ansehen in der Stadt, 0 bis 100 */
  standing: number;
  /** Gunst dir gegenüber, -100 bis 100 */
  favour: number;
  wish: GoodId;
  /** Tag der letzten Gefälligkeit (Gespräch, Geschenk) */
  courted: number;
  /** bis zu diesem Tag aus dem öffentlichen Leben verbannt */
  away: number;
}

/** Ein Auftrag der Stadt an deine Werkstatt */
export interface Contract {
  goods: Partial<Record<GoodId, number>>;
  pay: number;
  /** liefern bis zum Abend dieses Tages */
  until: number;
  text: string;
}

export interface Ballot {
  day: number;
  office: OfficeId;
  /** Stimmen je Bewerber (PLAYER oder Personen-Id) */
  votes: Record<string, number>;
  winner: string;
}

export interface PoliticsState {
  /** dein Ansehen, 0 bis 100 */
  reputation: number;
  seats: Seat[];
  persons: PersonState[];
  /** höchste Stufe, die du je bekleidet hast */
  highest: number;
  /** Amtsverbot bis zu diesem Tag */
  ban: number;
  /** Stadtkasse in Groschen */
  treasury: number;
  /** Verdacht, dass in der Stadtkasse etwas fehlt, 0 bis 100 */
  suspicion: number;
  /** was du der Stadtkasse entnommen hast und noch nicht aufgeflogen ist */
  taken: number;
  /** Tag, ab dem eine Befugnis wieder genutzt werden kann */
  ready: Partial<Record<PowerId, number>>;
  contract: Contract | null;
  /** Tag, an dem die Stadt den nächsten Auftrag vergibt */
  nextContract: number;
  /** Lage von Meister Wolters Tischlerei: 0 solide … 100 bankrott */
  ruin: number;
  /** Tag, an dem Wolter bankrott ging; null, solange er arbeitet */
  bankrupt: number | null;
  /** Tag der letzten Stiftung */
  donated: number;
  ballots: Ballot[];
}

// ------------------------------------------------------------ Befugnisse

export type PowerId = 'auftrag' | 'marktschau' | 'antrag' | 'griff' | 'buecher' | 'steuerpruefung' | 'anklage';

export interface Power {
  id: PowerId;
  tier: number;
  name: string;
  text: string;
  /** Tage bis zur nächsten Nutzung */
  cooldown: number;
  /** Kosten in Groschen aus deiner Kasse */
  cost?: number;
  risk?: string;
}

export const POWERS: Power[] = [
  { id: 'auftrag', tier: 1, name: 'Aufträge der Stadt', cooldown: 0,
    text: 'Die Stadt bestellt bei dir – Bretter für die Brunnen, Bänke für die Wachstube, später Gestühl für den Ratssaal. Sie zahlt über dem Marktpreis, je höher dein Amt, desto großzügiger.' },
  { id: 'marktschau', tier: 2, name: 'Marktschau bei Wolter', cooldown: 5,
    text: 'Du prüfst Meister Wolters Ware am Markt und findest immer etwas: Ein Teil seiner Stücke wird eingezogen, ein paar Tage liefert er weniger.' },
  { id: 'antrag', tier: 3, name: 'Antrag im Rat', cooldown: 4,
    text: 'Du bringst einen Beschluss ein. Der Rat stimmt sofort ab; als Bürgermeister erlässt du ihn kraft deines Amtes.' },
  { id: 'steuerpruefung', tier: 4, name: 'Schoßprüfung bei Wolter', cooldown: 6,
    text: 'Der Kämmerer prüft, was Wolter der Stadt schuldet. Die Strafe trifft ihn hart, eine Weile liefert er nur die Hälfte.' },
  { id: 'griff', tier: 4, name: 'Griff in die Stadtkasse', cooldown: 1,
    text: 'Ein paar Groschen wandern in deine eigene Kasse. Je mehr, desto eher fällt es auf.',
    risk: 'Fliegt es bei einer Rechnungsprüfung auf, verlierst du dein Amt, zahlst das Anderthalbfache zurück und darfst 20 Tage kein Amt bekleiden.' },
  { id: 'buecher', tier: 4, name: 'Bücher glätten', cooldown: 3, cost: 40,
    text: 'Der Stadtschreiber rückt ein paar Zahlen zurecht. Der Verdacht sinkt.' },
  { id: 'anklage', tier: 5, name: 'Anklage vor dem Rat', cooldown: 7, cost: 60,
    text: 'Du bezahlst Zeugen und klagst ein Ratsmitglied oder einen Amtsträger der Untreue an. Gelingt es, verliert er sein Amt und muss die Stadt für eine Weile meiden.',
    risk: 'Scheitert die Anklage, leidet dein Ansehen, und der Angeklagte vergisst es dir nicht.' },
];
export const POWER = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, Power>;

/** Beträge für den Griff in die Stadtkasse */
export const GRAB = [50, 150, 400];

// ------------------------------------------------------------ Beschlüsse

export interface EdictDef {
  id: string;
  name: string;
  text: string;
  days: number;
  /** zahlt die Stadtkasse beim Beschluss */
  cost: number;
  demand?: Partial<Record<GoodId, number>>;
  supply?: Partial<Record<SupplierId, number>>;
  /** Marktereignisse, die währenddessen nicht eintreten */
  blocks?: string[];
  note: string;
  /** Haltung einzelner Ratsherren zum Beschluss, zur Gunst addiert */
  bias: Record<string, number>;
  start: string;
  end: string;
}

export const EDICTS: EdictDef[] = [
  {
    id: 'zunftzwang', name: 'Zunftzwang für Möbel', days: 12, cost: 0,
    text: 'Fremde Händler dürfen keine Möbel mehr feilbieten – Lehnstühle, Schränke und Kästchen kommen nur noch aus der Stadt.',
    supply: { haendler: 0.3 }, blocks: ['moebelhaendler'],
    note: 'Zunftzwang: fremde Möbelhändler ausgesperrt',
    bias: { wolter: 30, lindow: -15, rabe: -10 },
    start: 'Der Rat beschließt den Zunftzwang: Fremde Händler dürfen keine Möbel mehr feilbieten.',
    end: 'Der Zunftzwang ist ausgelaufen, fremde Händler bieten wieder Möbel an.',
  },
  {
    id: 'holzzoll', name: 'Holzzoll aussetzen', days: 10, cost: 0,
    text: 'Flößer, Holzhauer und Sägemühle zahlen keinen Zoll am Tor. Es kommt mehr Holz in die Stadt, es wird billiger.',
    supply: { floesser: 1.35, holzhauer: 1.35, saegemuehle: 1.2 },
    note: 'Holzzoll ausgesetzt: mehr Holz auf dem Markt',
    bias: { grote: -25, schulte: 8, mollner: 6 },
    start: 'Der Rat setzt den Holzzoll aus. Die Flößer legen mehr Stämme an.',
    end: 'Der Holzzoll wird wieder erhoben.',
  },
  {
    id: 'bauprogramm', name: 'Bauprogramm der Stadt', days: 10, cost: 300,
    text: 'Die Stadt bessert Tore, Wachstube und Spital aus und stattet sie neu aus. Bretter, Tische, Schemel und Bettstätten sind gefragt. Kostet die Stadtkasse 300 Groschen.',
    demand: { bretter: 1.3, kiefernholz: 1.1, tisch: 1.25, schemel: 1.25, bettstatt: 1.25 },
    note: 'Bauprogramm der Stadt: Bauholz und Hausrat gefragt',
    bias: { grote: -15, brasche: 12, pape: 6 },
    start: 'Der Rat beschließt ein Bauprogramm: Tore, Wachstube und Spital werden ausgebessert und neu ausgestattet.',
    end: 'Das Bauprogramm der Stadt ist abgeschlossen.',
  },
  {
    id: 'festmarkt', name: 'Festmarkt ausrufen', days: 4, cost: 120,
    text: 'Gaukler, Spielleute und freies Bier aus der Stadtkasse: Leute aus dem Umland kommen und kaufen Hausrat. Kostet die Stadtkasse 120 Groschen.',
    demand: { holzgeschirr: 1.3, schemel: 1.2, tisch: 1.2, lehnstuhl: 1.2, truhe: 1.2, kunstkaestchen: 1.3, bettstatt: 1.15, schrank: 1.15 },
    note: 'Festmarkt: Käufer aus dem Umland',
    bias: { grote: 10, mollner: 10, rabe: 12, lindow: -5 },
    start: 'Der Rat ruft einen Festmarkt aus: Spielleute ziehen ein, das Umland kommt zum Kaufen.',
    end: 'Der Festmarkt ist vorüber.',
  },
];
export const EDICT = Object.fromEntries(EDICTS.map((e) => [e.id, e])) as Record<string, EdictDef>;

// ------------------------------------------------------------ Rechnungen

/** Was die Stadtkasse täglich an Schoß, Zoll und Strafen einnimmt */
export const CITY_REVENUE = 95;
/** Tage vor der Wahl, ab denen das Amt ausgeschrieben ist */
export const NOTICE_DAYS = 4;
export const ELECTION_HOUR = 10;
/** Gunst, ab der ein Ratsmitglied für dich bürgt */
export const SPONSOR_FAVOUR = 20;

export function initialPolitics(day: number, pick: (list: GoodId[]) => GoodId): PoliticsState {
  const seats: Seat[] = [];
  for (const office of OFFICES) for (let i = 0; i < office.seats; i++) seats.push({ office: office.id, holder: null, election: 0, applied: false });
  seats.forEach((seat, i) => {
    seat.holder = START_HOLDERS[i];
    seat.election = day + FIRST_ELECTION[i];
  });
  return {
    reputation: 15,
    seats,
    persons: PERSONS.map((p) => ({ id: p.id, standing: p.standing, favour: p.base + 4, wish: pick(p.wishes), courted: -1, away: -1 })),
    highest: 0,
    ban: -1,
    treasury: 1400,
    suspicion: 0,
    taken: 0,
    ready: {},
    contract: null,
    nextContract: day + 1,
    ruin: 10,
    bankrupt: null,
    donated: -1,
    ballots: [],
  };
}

/** Feste Zu- oder Abneigung zweier Bürger untereinander, -20 bis 20 */
export function relation(a: string, b: string): number {
  if (a === b) return 100;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 41) - 20;
}

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** Ratsmitglieder, die wählen: Inhaber der Ratssitze */
export function voters(state: PoliticsState): string[] {
  return state.seats.filter((s) => OFFICE[s.office].council && s.holder !== null).map((s) => s.holder!);
}

/** Wie sehr ein Ratsmitglied einen Bewerber schätzt (ohne Zufall). */
export function esteem(state: PoliticsState, voter: string, candidate: string, incumbent: string | null): number {
  if (voter === candidate) return 1000;
  const bonus = candidate === incumbent ? 6 : 0;
  if (candidate === PLAYER) {
    const person = state.persons.find((p) => p.id === voter)!;
    return person.favour + (state.reputation - 40) / 2 + bonus;
  }
  const standing = state.persons.find((p) => p.id === candidate)?.standing ?? 30;
  return relation(voter, candidate) + (standing - 40) / 2 + bonus;
}

/** Bewerber für einen Sitz: der Amtsinhaber, ein Herausforderer und du, wenn du dich beworben hast. */
export function candidates(state: PoliticsState, seat: Seat, day: number): string[] {
  const list: string[] = [];
  if (seat.holder) list.push(seat.holder);
  if (seat.applied && seat.holder !== PLAYER) list.push(PLAYER);
  const challenger = challengerFor(state, seat, day);
  if (challenger) list.push(challenger);
  return list;
}

/** Der angesehenste Bürger ohne Amt, der nicht verbannt ist – er tritt gegen den Amtsinhaber an. */
export function challengerFor(state: PoliticsState, seat: Seat, day: number): string | null {
  const seated = new Set(state.seats.map((s) => s.holder));
  const free = state.persons.filter((p) => !seated.has(p.id) && p.away < day && !(p.id === 'wolter' && state.bankrupt !== null));
  if (free.length === 0) return null;
  // Für niedere Ämter treten eher die weniger Angesehenen an, für hohe die Angesehensten
  const tier = OFFICE[seat.office].tier;
  const score = (p: PersonState) => (tier >= 3 ? p.standing : -Math.abs(p.standing - 25 - tier * 5));
  // Von Wahl zu Wahl wechseln sich die beiden Passendsten ab
  const ranked = [...free].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  return ranked[seat.election % Math.min(2, ranked.length)].id;
}

export interface Leaning {
  voter: string;
  /** Bewerber, den das Ratsmitglied gerade vorzieht */
  choice: string;
  /** Vorsprung vor dem Zweitbesten; unter 8 ist die Stimme unsicher */
  margin: number;
}

/** Wie die Ratsmitglieder gerade stimmen würden (ohne Zufall). */
export function forecast(state: PoliticsState, seat: Seat, day: number): Leaning[] {
  const list = candidates(state, seat, day);
  return voters(state).filter((v) => v !== PLAYER).map((voter) => {
    const ranked = list.map((c) => ({ c, e: esteem(state, voter, c, seat.holder) })).sort((a, b) => b.e - a.e);
    return { voter, choice: ranked[0]?.c ?? '', margin: ranked.length > 1 ? ranked[0].e - ranked[1].e : 99 };
  });
}
