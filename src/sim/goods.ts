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
  /** Bestand, bei dem der Markt den Grundpreis zahlt */
  target: number;
  /** true: Der Karren kann die Ware am Markt einkaufen */
  purchase: boolean;
}

export const GOODS: Good[] = [
  { id: 'kiefernholz', name: 'Kiefernholz', price: 8, weight: 4, target: 40, purchase: true },
  { id: 'eichenholz', name: 'Eichenholz', price: 16, weight: 4, target: 20, purchase: true },
  { id: 'eisenbeschlag', name: 'Eisenbeschlag', price: 12, weight: 1, target: 24, purchase: true },
  { id: 'bretter', name: 'Bretter', price: 4, weight: 1, target: 40, purchase: true },
  { id: 'eichenbohlen', name: 'Eichenbohlen', price: 9, weight: 1, target: 30, purchase: false },
  { id: 'holzgeschirr', name: 'Holzgeschirr', price: 3, weight: 1, target: 60, purchase: false },
  { id: 'schemel', name: 'Schemel', price: 14, weight: 2, target: 12, purchase: false },
  { id: 'tisch', name: 'Tisch', price: 48, weight: 6, target: 6, purchase: false },
  { id: 'lehnstuhl', name: 'Lehnstuhl', price: 40, weight: 3, target: 8, purchase: false },
  { id: 'truhe', name: 'Truhe', price: 70, weight: 6, target: 5, purchase: false },
  { id: 'kunstkaestchen', name: 'Kunstkästchen', price: 110, weight: 2, target: 4, purchase: false },
  { id: 'bettstatt', name: 'Bettstatt', price: 140, weight: 10, target: 3, purchase: false },
  { id: 'schrank', name: 'Schrank', price: 160, weight: 12, target: 3, purchase: false },
  { id: 'chorgestuehl', name: 'Chorgestühl', price: 420, weight: 20, target: 1, purchase: false },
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
