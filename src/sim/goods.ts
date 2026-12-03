// Waren und Rezepte der Tischlerei. Preise in Groschen, Gewicht in Traglasten
// (bestimmt, wie viel in Lager und Karren passt).
import type { FittingId } from './workshop.ts';

export type GoodId =
  | 'kiefernholz' | 'eichenholz' | 'eisenbeschlag' | 'bretter' | 'eichenbohlen'
  | 'holzgeschirr' | 'schemel' | 'tisch' | 'lehnstuhl' | 'truhe' | 'kunstkaestchen'
  | 'bettstatt' | 'schrank' | 'chorgestuehl';

export interface Good {
  id: GoodId;
  name: string;
  /** Grundpreis je Stück bei ausgeglichenem Markt */
  price: number;
  weight: number;
  /** Vorrat am Markt, bei dem der Grundpreis gilt – bei üblicher Nachfrage */
  target: number;
  /** Stück, die die Stadt an einem Tag zum Grundpreis abnimmt */
  demand: number;
  /** wer die Ware in der Stadt kauft */
  buyers: string;
  /** true: Der Karren kann die Ware am Markt einkaufen */
  purchase: boolean;
}

export const GOODS: Good[] = [
  { id: 'kiefernholz', name: 'Kiefernholz', price: 8, weight: 4, target: 40, demand: 24, buyers: 'Bürger als Brennholz, Böttcher und Zimmerleute', purchase: true },
  { id: 'eichenholz', name: 'Eichenholz', price: 16, weight: 4, target: 20, demand: 8, buyers: 'Zimmerleute und Böttcher', purchase: true },
  { id: 'eisenbeschlag', name: 'Eisenbeschlag', price: 12, weight: 1, target: 24, demand: 6, buyers: 'Wagner, Zimmerleute und Schreiner', purchase: true },
  { id: 'bretter', name: 'Bretter', price: 4, weight: 1, target: 40, demand: 20, buyers: 'Bauleute und Bürger', purchase: true },
  { id: 'eichenbohlen', name: 'Eichenbohlen', price: 9, weight: 1, target: 30, demand: 4, buyers: 'Zimmerleute und Bootsbauer', purchase: false },
  { id: 'holzgeschirr', name: 'Holzgeschirr', price: 3, weight: 1, target: 60, demand: 18, buyers: 'Bürger und Garküchen', purchase: false },
  { id: 'schemel', name: 'Schemel', price: 14, weight: 2, target: 12, demand: 6, buyers: 'Bürger', purchase: false },
  { id: 'tisch', name: 'Tisch', price: 48, weight: 6, target: 6, demand: 2, buyers: 'Bürger und Wirtshäuser', purchase: false },
  { id: 'lehnstuhl', name: 'Lehnstuhl', price: 40, weight: 3, target: 8, demand: 2, buyers: 'wohlhabende Bürger', purchase: false },
  { id: 'truhe', name: 'Truhe', price: 70, weight: 6, target: 5, demand: 1.2, buyers: 'Brautleute und Kaufleute', purchase: false },
  { id: 'kunstkaestchen', name: 'Kunstkästchen', price: 110, weight: 2, target: 4, demand: 0.5, buyers: 'Ratsherren und Kaufleute', purchase: false },
  { id: 'bettstatt', name: 'Bettstatt', price: 140, weight: 10, target: 3, demand: 0.6, buyers: 'Brautleute und Wirtshäuser', purchase: false },
  { id: 'schrank', name: 'Schrank', price: 160, weight: 12, target: 3, demand: 0.5, buyers: 'reiche Bürger und der Rat', purchase: false },
  { id: 'chorgestuehl', name: 'Chorgestühl', price: 420, weight: 20, target: 1, demand: 0.05, buyers: 'Kirchen und Klöster', purchase: false },
];

export const GOOD = Object.fromEntries(GOODS.map((g) => [g.id, g])) as Record<GoodId, Good>;

export type Stock = Record<GoodId, number>;
export type Amounts = Partial<Record<GoodId, number>>;

export function emptyStock(): Stock {
  return Object.fromEntries(GOODS.map((g) => [g.id, 0])) as Stock;
}

export function weightOf(amounts: Amounts): number {
  let sum = 0;
  for (const good of GOODS) sum += (amounts[good.id] ?? 0) * good.weight;
  return sum;
}

export type RecipeId =
  | 'bretter' | 'holzgeschirr' | 'schemel' | 'tisch' | 'lehnstuhl' | 'truhe'
  | 'bettstatt' | 'eichenbohlen' | 'schrank' | 'kunstkaestchen' | 'chorgestuehl';

export interface Recipe {
  id: RecipeId;
  name: string;
  inputs: Amounts;
  output: GoodId;
  amount: number;
  /** Arbeitsstunden eines Gesellen */
  hours: number;
  /** true: nur ein Geselle beherrscht das Stück, kein Lehrling */
  master: boolean;
  /** Ausstattung der Werkstatt, ohne die das Stück nicht gefertigt werden kann */
  needs?: FittingId;
}

export const RECIPES: Recipe[] = [
  { id: 'bretter', name: 'Bretter sägen', inputs: { kiefernholz: 1 }, output: 'bretter', amount: 4, hours: 1.5, master: false },
  { id: 'holzgeschirr', name: 'Holzgeschirr', inputs: { kiefernholz: 1 }, output: 'holzgeschirr', amount: 6, hours: 2, master: false, needs: 'schnitzbank' },
  { id: 'schemel', name: 'Schemel', inputs: { bretter: 2 }, output: 'schemel', amount: 1, hours: 1.5, master: false },
  { id: 'tisch', name: 'Tisch', inputs: { bretter: 5 }, output: 'tisch', amount: 1, hours: 4, master: false },
  { id: 'lehnstuhl', name: 'Lehnstuhl', inputs: { bretter: 4 }, output: 'lehnstuhl', amount: 1, hours: 3, master: false, needs: 'drechselbank' },
  { id: 'truhe', name: 'Truhe', inputs: { bretter: 4, eisenbeschlag: 1 }, output: 'truhe', amount: 1, hours: 5, master: true, needs: 'leimkueche' },
  { id: 'bettstatt', name: 'Bettstatt', inputs: { bretter: 6, eichenholz: 3 }, output: 'bettstatt', amount: 1, hours: 7, master: true, needs: 'trockenboden' },
  { id: 'eichenbohlen', name: 'Eichenbohlen sägen', inputs: { eichenholz: 1 }, output: 'eichenbohlen', amount: 3, hours: 2, master: false, needs: 'saegegrube' },
  { id: 'schrank', name: 'Schrank', inputs: { bretter: 6, eichenbohlen: 3, eisenbeschlag: 1 }, output: 'schrank', amount: 1, hours: 8, master: true, needs: 'intarsientisch' },
  { id: 'kunstkaestchen', name: 'Kunstkästchen', inputs: { eichenbohlen: 2, eisenbeschlag: 2 }, output: 'kunstkaestchen', amount: 1, hours: 6, master: true, needs: 'intarsientisch' },
  { id: 'chorgestuehl', name: 'Chorgestühl', inputs: { eichenbohlen: 10, bretter: 6 }, output: 'chorgestuehl', amount: 1, hours: 18, master: true, needs: 'bildschnitzerei' },
];

export const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.id, r])) as Record<RecipeId, Recipe>;
