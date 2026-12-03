// Marktpreise: Jede Ware hat einen Vorrat am Markt. Liegt er unter dem
// Bezugsvorrat (was die Stadt gerade braucht), steigt der Preis, bei
// Überangebot fällt er. Woher Ware kommt und wohin sie geht, regelt
// economy.ts.
import { GOOD, GOODS, type GoodId, type Stock } from './goods.ts';

const ELASTICITY = 0.5;
const MIN_FACTOR = 0.5;
const MAX_FACTOR = 2.2;
export const SELL_FACTOR = 0.9;
export const BUY_FACTOR = 1.1;

export function initialMarket(): Stock {
  return Object.fromEntries(GOODS.map((g) => [g.id, g.target])) as Stock;
}

/** Mittelkurs je Stück beim gegebenen Marktbestand; ref ist der Bezugsvorrat. */
export function midPrice(market: Stock, id: GoodId, ref = GOOD[id].target): number {
  const good = GOOD[id];
  const factor = (ref / Math.max(market[id], 0.5)) ** ELASTICITY;
  return good.price * Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, factor));
}

/** Was der Markt für ein Stück zahlt. */
export function sellPrice(market: Stock, id: GoodId, ref?: number): number {
  return Math.max(1, Math.round(midPrice(market, id, ref) * SELL_FACTOR));
}

/** Was ein Stück am Markt kostet. */
export function buyPrice(market: Stock, id: GoodId, ref?: number): number {
  return Math.max(1, Math.round(midPrice(market, id, ref) * BUY_FACTOR));
}

/** Verkauft count Stück nacheinander; jedes Stück drückt den Preis. Liefert den Erlös. */
export function sell(market: Stock, id: GoodId, count: number, ref?: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += sellPrice(market, id, ref);
    market[id] += 1;
  }
  return total;
}

/** Kauft bis zu count Stück, solange Geld und Marktbestand reichen. */
export function buy(market: Stock, id: GoodId, count: number, money: number, ref?: number): { bought: number; cost: number } {
  let bought = 0;
  let cost = 0;
  while (bought < count && market[id] >= 1) {
    const price = buyPrice(market, id, ref);
    if (cost + price > money) break;
    cost += price;
    market[id] -= 1;
    bought++;
  }
  return { bought, cost };
}

/** Preisstand gegenüber dem Grundpreis: -1 billig, 0 üblich, 1 teuer. */
export function trend(market: Stock, id: GoodId, ref?: number): -1 | 0 | 1 {
  const ratio = midPrice(market, id, ref) / GOOD[id].price;
  return ratio > 1.12 ? 1 : ratio < 0.88 ? -1 : 0;
}
