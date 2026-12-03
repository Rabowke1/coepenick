// Waren und Rezepte der Tischlerei. Preise in Groschen, Gewicht in Traglasten
// (bestimmt, wie viel in Lager und Karren passt).

export type GoodId =
  | 'kiefernholz' | 'eichenholz' | 'eisenbeschlag' | 'bretter'
  | 'schemel' | 'tisch' | 'truhe' | 'schrank';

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
  { id: 'schemel', name: 'Schemel', price: 14, weight: 2, target: 12, purchase: false },
  { id: 'tisch', name: 'Tisch', price: 48, weight: 6, target: 6, purchase: false },
  { id: 'truhe', name: 'Truhe', price: 70, weight: 6, target: 5, purchase: false },
  { id: 'schrank', name: 'Schrank', price: 150, weight: 12, target: 3, purchase: false },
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

export type RecipeId = 'bretter' | 'schemel' | 'tisch' | 'truhe' | 'schrank';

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
}

export const RECIPES: Recipe[] = [
  { id: 'bretter', name: 'Bretter sägen', inputs: { kiefernholz: 1 }, output: 'bretter', amount: 4, hours: 1.5, master: false },
  { id: 'schemel', name: 'Schemel', inputs: { bretter: 2 }, output: 'schemel', amount: 1, hours: 1.5, master: false },
  { id: 'tisch', name: 'Tisch', inputs: { bretter: 5 }, output: 'tisch', amount: 1, hours: 4, master: false },
  { id: 'truhe', name: 'Truhe', inputs: { bretter: 4, eisenbeschlag: 1 }, output: 'truhe', amount: 1, hours: 5, master: true },
  { id: 'schrank', name: 'Schrank', inputs: { bretter: 6, eichenholz: 2, eisenbeschlag: 1 }, output: 'schrank', amount: 1, hours: 9, master: true },
];

export const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.id, r])) as Record<RecipeId, Recipe>;
