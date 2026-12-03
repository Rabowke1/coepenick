// Marktpreise: Jede Ware hat einen Bestand am Markt. Liegt er unter dem
// Sollbestand, steigt der Preis, bei Überangebot fällt er. Bürger und
// fahrende Händler ziehen den Bestand im Lauf des Tages zurück zum Soll.
import { GOOD, GOODS, type GoodId, type Stock } from './goods.ts';

const ELASTICITY = 0.7;
const MIN_FACTOR = 0.35;
const MAX_FACTOR = 3;
/** Anteil der Lücke zum Sollbestand, der sich je Marktstunde schließt */
export const DRIFT_PER_HOUR = 0.08;
export const SELL_FACTOR = 0.9;
export const BUY_FACTOR = 1.1;

export function initialMarket(): Stock {
  return Object.fromEntries(GOODS.map((g) => [g.id, g.target])) as Stock;
}

/** Mittelkurs je Stück beim gegebenen Marktbestand. */
export function midPrice(market: Stock, id: GoodId): number {
  const good = GOOD[id];
  const factor = (good.target / Math.max(market[id], 0.5)) ** ELASTICITY;
  return good.price * Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, factor));
}

/** Was der Markt für ein Stück zahlt. */
export function sellPrice(market: Stock, id: GoodId): number {
  return Math.max(1, Math.round(midPrice(market, id) * SELL_FACTOR));
}

/** Was ein Stück am Markt kostet. */
export function buyPrice(market: Stock, id: GoodId): number {
  return Math.max(1, Math.round(midPrice(market, id) * BUY_FACTOR));
}

/** Verkauft count Stück nacheinander; jedes Stück drückt den Preis. Liefert den Erlös. */
export function sell(market: Stock, id: GoodId, count: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += sellPrice(market, id);
    market[id] += 1;
  }
  return total;
}

/** Kauft bis zu count Stück, solange Geld und Marktbestand reichen. */
export function buy(market: Stock, id: GoodId, count: number, money: number): { bought: number; cost: number } {
  let bought = 0;
  let cost = 0;
  while (bought < count && market[id] >= 1) {
    const price = buyPrice(market, id);
    if (cost + price > money) break;
    cost += price;
    market[id] -= 1;
    bought++;
  }
  return { bought, cost };
}

/** Eine Marktstunde: Bestände wandern zum Soll zurück. */
export function drift(market: Stock): void {
  for (const good of GOODS) market[good.id] += (good.target - market[good.id]) * DRIFT_PER_HOUR;
}

/** Preisstand gegenüber dem Grundpreis: -1 billig, 0 üblich, 1 teuer. */
export function trend(market: Stock, id: GoodId): -1 | 0 | 1 {
  const ratio = midPrice(market, id) / GOOD[id].price;
  return ratio > 1.12 ? 1 : ratio < 0.88 ? -1 : 0;
}
