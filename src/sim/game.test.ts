import { describe, expect, it } from 'vitest';
import { createLayout } from '../world/layout.js';
import { GOOD, GOODS } from './goods.ts';
import * as economy from './economy.ts';
import * as growth from './growth.ts';
import * as market from './market.ts';
import { DOOR } from './nav.ts';
import { CART_CAPACITY, Game, TICKS_PER_DAY, TICKS_PER_HOUR, dateOf, isWorkTime, monthOf } from './game.ts';
import { OFFICE, PERSONS, PLAYER, voters } from './politics.ts';
import type { Stock } from './goods.ts';

const world = createLayout();
const run = (game: Game, hours: number) => {
  for (let i = 0; i < hours * TICKS_PER_HOUR; i++) game.tick();
};
const runUntil = (game: Game, hour: number) => {
  do game.tick(); while (Math.abs(game.hours - hour) > 1e-9);
};
/** ein Markttag ohne Zufall: Lieferungen, Käufe, Marktschluss */
const marketDay = (stock: Stock, eco: economy.EconomyState, month: string) => {
  for (let h = 0; h < economy.MARKET_HOURS; h++) economy.marketHour(stock, eco, month);
  return economy.marketClose(stock, eco, month);
};

describe('Markt', () => {
  it('zahlt bei ausgeglichenem Bestand den Grundpreis mit Handelsspanne', () => {
    const stock = market.initialMarket();
    expect(market.sellPrice(stock, 'tisch')).toBe(Math.round(GOOD.tisch.price * 0.9));
    expect(market.buyPrice(stock, 'tisch')).toBe(Math.round(GOOD.tisch.price * 1.1));
  });

  it('drückt den Preis mit jedem verkauften Stück und erholt sich über die Tage', () => {
    const stock = market.initialMarket();
    const eco = economy.initialEconomy();
    const first = market.sellPrice(stock, 'schemel');
    const income = market.sell(stock, 'schemel', 10);
    expect(income).toBeLessThan(first * 10);
    const low = market.midPrice(stock, 'schemel');
    for (let day = 0; day < 12; day++) marketDay(stock, eco, 'Mai');
    expect(market.midPrice(stock, 'schemel')).toBeGreaterThan(low);
    expect(market.midPrice(stock, 'schemel') / GOOD.schemel.price).toBeGreaterThan(0.85);
    expect(eco.history.schemel).toHaveLength(12);
  });

  it('kauft nur, solange Geld und Ware reichen', () => {
    const stock = market.initialMarket();
    expect(market.buy(stock, 'eichenholz', 5, 20).bought).toBe(1);
    stock.eichenholz = 2;
    expect(market.buy(stock, 'eichenholz', 5, 10000).bought).toBe(2);
  });
});

describe('Warenwirtschaft', () => {
  it('kennt die Monate des Spieljahrs', () => {
    expect(monthOf(0)).toBe('Mai');
    expect(monthOf(31)).toBe('Juni');
    expect(monthOf(245)).toBe('Januar');
    expect(monthOf(365)).toBe('Mai');
  });

  it('lässt den Wettbewerber zurückweichen, wenn du den Markt überschwemmst', () => {
    const stock = market.initialMarket();
    const eco = economy.initialEconomy();
    const news: string[] = [];
    for (let day = 0; day < 20; day++) {
      market.sell(stock, 'schemel', 15);
      news.push(...marketDay(stock, eco, 'Mai'));
    }
    expect(eco.rates.wolter.schemel!).toBeLessThan(economy.SUPPLIER.wolter.goods.schemel! * 0.75);
    expect(news.join(' ')).toMatch(/Meister Wolters Tischlerei bringt kaum noch Schemel/);
    expect(market.midPrice(stock, 'schemel')).toBeLessThan(GOOD.schemel.price * 0.8);
  });

  it('macht Brennholz im Winter teurer', () => {
    const eco = economy.initialEconomy();
    expect(economy.reference(eco, 'kiefernholz', 'Dezember')).toBeGreaterThan(economy.reference(eco, 'kiefernholz', 'Mai'));
    expect(economy.supplyOf(eco, 'kiefernholz', 'Januar').total).toBeLessThan(economy.supplyOf(eco, 'kiefernholz', 'Mai').total);
    expect(economy.notes(eco, 0, 'Dezember').map((n) => n.text).join(' ')).toMatch(/Brennholz/);
  });

  it('lässt Ereignisse wirken und wieder enden', () => {
    const stock = market.initialMarket();
    const eco = economy.initialEconomy();
    const normal = economy.supplyOf(eco, 'kiefernholz', 'Mai').total;
    eco.events.push({ id: 'hochwasser', until: 3 });
    expect(economy.supplyOf(eco, 'kiefernholz', 'Mai').total).toBeLessThan(normal * 0.5);
    expect(economy.reasons(eco, 'kiefernholz', 'Mai').join(' ')).toMatch(/Hochwasser/);
    for (let day = 0; day < 3; day++) marketDay(stock, eco, 'Mai');
    expect(market.midPrice(stock, 'kiefernholz')).toBeGreaterThan(GOOD.kiefernholz.price * 1.15);
    expect(economy.marketMorning(stock, eco, 3, 'Mai', () => 0.99)).toEqual(['Das Hochwasser ist abgeflossen, die Flößer kommen wieder.']);
    expect(eco.events).toHaveLength(0);
  });

  it('bringt mit einem Händlerzug sofort Ware auf den Markt', () => {
    const stock = market.initialMarket();
    const eco = economy.initialEconomy();
    for (const event of economy.EVENTS) if (event.id !== 'eisenhaendler') eco.last[event.id] = 0;
    const before = stock.eisenbeschlag;
    expect(economy.marketMorning(stock, eco, 5, 'Mai', () => 0)[0]).toMatch(/Eisenwaren/);
    expect(stock.eisenbeschlag).toBe(before + 14);
    expect(eco.events).toHaveLength(0);
  });

  it('führt im Spiel einen Preisverlauf und übernimmt Spielstände der Fassung 2', () => {
    const game = Game.create(world);
    run(game, 3 * 24);
    expect(game.state.economy.history.bretter).toHaveLength(3);
    expect(game.sellPrice('tisch')).toBeGreaterThan(0);

    const old = JSON.parse(game.serialize());
    old.version = 2;
    delete old.economy;
    const loaded = Game.load(world, JSON.stringify(old))!;
    expect(loaded).not.toBeNull();
    expect(loaded.state.economy.history.bretter).toHaveLength(0);
    run(loaded, 24);
    expect(loaded.state.economy.history.bretter).toHaveLength(1);
  });
});

describe('Laden, Kassenbuch und Nacht', () => {
  it('lockt Kunden in den Laden, die fertige Ware kaufen, aber keine Rohstoffe', () => {
    const game = Game.create(world);
    game.state.orders = [];
    Object.assign(game.state.storage, { schemel: 20, tisch: 10, holzgeschirr: 40, truhe: 4, kiefernholz: 20, bretter: 30 });
    const raw = { kiefernholz: 20, bretter: 30 };
    const money = game.state.money;
    runUntil(game, 18.5);
    const shop = game.state.shop.yesterday!;
    expect(shop.visitors).toBeGreaterThan(1);
    expect(shop.income).toBeGreaterThan(0);
    expect(game.state.storage.kiefernholz).toBe(raw.kiefernholz);
    expect(game.state.storage.bretter).toBe(raw.bretter);
    const book = game.dayBook(game.day);
    expect(book.income.laden).toBe(shop.income);
    expect(game.state.money).toBe(money + shop.income - game.wages);
    expect(game.state.finance.journal.some((b) => b.category === 'laden' && /kauft/.test(b.text))).toBe(true);
    expect(game.state.log.some((l) => /Ladenschluss/.test(l.text))).toBe(true);
  });

  it('verkauft im Laden nur, was angeboten wird, und zum Preis der Preisstufe', () => {
    const game = Game.create(world);
    game.state.orders = [];
    for (const id of ['holzgeschirr', 'schemel', 'tisch', 'lehnstuhl', 'truhe', 'kunstkaestchen', 'bettstatt', 'schrank', 'chorgestuehl'] as const) {
      game.setOffer(id, false);
    }
    game.state.storage.schemel = 20;
    game.craftsmen.forEach((a) => (a.job = null));
    runUntil(game, 18.5);
    expect(game.state.storage.schemel).toBe(20);
    expect(game.state.shop.yesterday!.income).toBe(0);

    game.setPolicy('teuer');
    const dear = game.shopPrice('tisch');
    game.setPolicy('guenstig');
    expect(game.shopPrice('tisch')).toBeLessThan(dear);
    expect(game.customersPerDay).toBeGreaterThan(0);
  });

  it('führt ein Kassenbuch mit Tagen und Buchungen', () => {
    const game = Game.create(world);
    run(game, 3 * 24);
    const days = game.state.finance.days;
    expect(days.length).toBeGreaterThanOrEqual(3);
    expect(days.every((d) => (d.expenses.loehne ?? 0) > 0)).toBe(true);
    expect(game.state.finance.journal.filter((b) => b.category === 'loehne')).toHaveLength(3);
  });

  it('überspringt die Nacht bis sechs Uhr', () => {
    const game = Game.create(world);
    runUntil(game, 12);
    expect(game.canSleep).toBe(false);
    expect(game.skipNight()).toBe(0);
    runUntil(game, 23);
    const day = game.day;
    expect(game.skipNight()).toBe(7 * TICKS_PER_HOUR);
    expect(game.hours).toBe(6);
    expect(game.day).toBe(day + 1);
  });
});

describe('Wegenetz', () => {
  const game = Game.create(world);
  it('verbindet jede Haustür mit Werkstatt und Markt', () => {
    const { nav } = game;
    for (const door of nav.doors) {
      expect(nav.route(door, nav.yard.hobelbank), `Tür ${door}`).not.toBeNull();
      expect(nav.route(nav.cartMarket, door), `Tür ${door}`).not.toBeNull();
    }
    for (const spot of [...nav.stallBack, ...nav.stallFront, ...nav.wellSpots]) {
      expect(nav.route(nav.yard.karren, spot)).not.toBeNull();
    }
  });

  it('erschließt die Bauplätze der Neuen Gasse, ohne die übrigen Knoten zu verschieben', () => {
    const { nav } = game;
    expect(world.plots.length).toBeGreaterThan(20);
    expect(nav.plotDoors).toHaveLength(world.plots.length);
    expect(nav.baseCount).toBeLessThan(nav.x.length);
    // Türen der alten Häuser und die Werkstatt liegen vor dem Neubauviertel
    expect(Math.max(...nav.doors, ...Object.values(nav.yard))).toBeLessThan(nav.baseCount);
    for (const [i, door] of nav.plotDoors.entries()) {
      expect(door).toBeGreaterThanOrEqual(nav.baseCount);
      expect(nav.route(door, nav.stallFront[0]), `Bauplatz ${i}`).not.toBeNull();
      for (const spot of nav.plotSpots[i]) expect(nav.route(nav.doors[0], spot)).not.toBeNull();
    }
  });

  it('führt Wege nicht durch fremde Häuser', () => {
    const { nav } = game;
    const route = nav.route(nav.doors[0], nav.doors[nav.doors.length - 1])!;
    expect(route.slice(1, -1).every((n) => nav.kind[n] !== DOOR)).toBe(true);
  });
});

describe('Tageslauf', () => {
  it('beginnt am 1. Mai 1400 um sechs Uhr', () => {
    const game = Game.create(world);
    expect(game.hours).toBe(6);
    expect(dateOf(game.day)).toBe('1. Mai 1400');
    expect(dateOf(31)).toBe('1. Juni 1400');
    expect(dateOf(245)).toBe('1. Januar 1401');
  });

  it('lässt nachts niemanden arbeiten und kaum jemanden auf der Gasse', () => {
    const game = Game.create(world);
    runUntil(game, 10);
    const outside = () => game.state.agents.filter((a) => !a.inside).length;
    expect(game.craftsmen.every((a) => a.act === 'arbeitet')).toBe(true);
    expect(outside()).toBeGreaterThan(30);

    runUntil(game, 12.5);
    expect(game.craftsmen.every((a) => a.act !== 'arbeitet')).toBe(true);

    runUntil(game, 2);
    expect(isWorkTime(game.hours)).toBe(false);
    expect(game.staff.every((a) => a.inside && a.act !== 'arbeitet')).toBe(true);
    expect(outside()).toBeLessThanOrEqual(3); // ein paar Nachtschwärmer auf dem Heimweg
    const before = JSON.stringify(game.state.storage);
    run(game, 2);
    expect(outside()).toBe(0);
    expect(JSON.stringify(game.state.storage)).toBe(before);
  });

  it('fertigt tagsüber Waren aus dem Lager und zahlt abends Lohn', () => {
    const game = Game.create(world);
    const money = game.state.money;
    game.setOffer('schemel', false);
    runUntil(game, 19);
    expect(game.state.storage.schemel).toBeGreaterThan(2);
    expect(game.state.storage.kiefernholz).toBeLessThan(6);
    expect(game.state.money).toBe(money - game.wages);
    expect(game.dayBook(game.day).expenses.loehne).toBe(game.wages);
  });

  it('spart Material für den Auftrag weiter oben im Buch auf', () => {
    const game = Game.create(world);
    game.setOffer('schemel', false);
    game.setOffer('tisch', false);
    game.state.orders = [];
    game.state.storage.bretter = 0;
    game.state.storage.kiefernholz = 20;
    // Tisch braucht fünf Bretter, Schemel zwei: Ohne Rücklage nähmen die Schemel jedes Brett weg
    game.addOrder('tisch', 0);
    game.addOrder('schemel', 0);
    game.addOrder('bretter', 0);
    runUntil(game, 19);
    expect(game.state.orders[0].done).toBeGreaterThan(0);
    expect(game.state.storage.tisch).toBeGreaterThan(0);
  });

  it('lässt das Gesinde im Haus, solange es nichts zu tun gibt', () => {
    const game = Game.create(world);
    game.state.orders = [];
    run(game, 3);
    expect(game.staff.every((a) => a.inside)).toBe(true);
    expect(game.workshopStatus().problem?.short).toBe('keine Aufträge');
    expect(game.state.log.filter((entry) => entry.text.includes('steht still'))).toHaveLength(1);

    game.addOrder('schemel', 1);
    run(game, 1);
    expect(game.workshopStatus()).toMatchObject({ working: 1, problem: null });
    expect(game.craftsmen.filter((a) => !a.inside && a.act === 'arbeitet')).toHaveLength(1);
    expect(game.craftsmen.filter((a) => a.inside)).toHaveLength(1);
  });

  it('nennt den Grund, wenn die Werkstatt stillsteht', () => {
    const game = Game.create(world);
    for (const good of GOODS) game.state.storage[good.id] = 0;
    game.craftsmen.forEach((a) => (a.job = null)); // die Stücke von sechs Uhr früh verwerfen
    run(game, 1);
    expect(game.workshopStatus().problem).toEqual({ short: 'Material fehlt', text: 'Es fehlt Material: Kiefernholz, Bretter.' });
    expect(game.craftsmen.every((a) => a.inside)).toBe(true);

    game.state.storage.kiefernholz = 2;
    run(game, 1);
    expect(game.workshopStatus().problem).toBeNull();

    game.state.orders = [];
    expect(game.addOrder('truhe', 1)).toMatch(/Leimküche/);
    game.state.workshop.fittings.push('leimkueche');
    expect(game.addOrder('truhe', 1)).toBeNull();
    for (const agent of game.craftsmen.filter((a) => a.role === 'geselle')) game.dismiss(agent.id);
    game.craftsmen.forEach((a) => (a.job = null));
    expect(game.workshopStatus().problem?.short).toBe('Geselle fehlt');
    for (const agent of game.craftsmen) game.dismiss(agent.id);
    expect(game.workshopStatus().problem?.short).toBe('kein Gesinde');
  });

  it('nimmt Lehrlingen die Meisterstücke nicht ab', () => {
    const game = Game.create(world);
    game.state.orders = [];
    game.state.workshop.fittings.push('leimkueche');
    game.addOrder('truhe', 0);
    game.state.storage.bretter = 40;
    game.state.storage.eisenbeschlag = 5;
    runUntil(game, 11.9);
    const [geselle, lehrling] = game.craftsmen;
    expect(geselle.job?.recipe).toBe('truhe');
    expect(lehrling.job).toBeNull();
  });
});

describe('Ausbau', () => {
  const rich = (game: Game) => {
    game.state.money = 5000;
    Object.assign(game.state.storage, { bretter: 60, eichenholz: 30, eisenbeschlag: 10 });
  };
  const finish = (game: Game) => {
    for (let i = 0; i < 20 * TICKS_PER_DAY && game.state.workshop.build; i++) game.tick();
  };

  it('beginnt mit der kleinen Werkstatt: zwei Arbeitsplätze, ohne Truhe und Schrank', () => {
    const game = Game.create(world);
    expect(game.state.workshop).toEqual({ level: 1, fittings: [], build: null });
    expect(game.workplaces).toBe(2);
    expect(game.storageCapacity).toBe(160);
    expect(game.unlocked('schemel') && game.unlocked('tisch') && game.unlocked('bretter')).toBe(true);
    expect(game.unlocked('truhe') || game.unlocked('schrank')).toBe(false);
    expect(game.hire('geselle')).toMatch(/Ausbau/);
  });

  it('baut mit Zimmerleuten bei Tag zur nächsten Stufe aus', () => {
    const game = Game.create(world);
    expect(game.upgrade()).toMatch(/Es fehlen .*Groschen/);
    rich(game);
    const money = game.state.money;
    expect(game.upgrade()).toBeNull();
    expect(game.state.money).toBe(money - 450);
    expect(game.state.storage.bretter).toBe(40);
    expect(game.upgrade()).toMatch(/schon gebaut/);
    // nur die Zimmerleute der Werkstatt, nicht die der Baustellen in der Stadt
    const builders = () => game.state.agents.filter((a) => a.role === 'zimmermann' && a.site === undefined);
    expect(builders()).toHaveLength(2);
    expect(game.staff.some((a) => a.role === 'zimmermann')).toBe(false);

    runUntil(game, 10);
    expect(builders().every((a) => a.act === 'arbeitet' && !a.inside)).toBe(true);
    expect(game.buildProgress()).toBeGreaterThan(0.1);
    runUntil(game, 2);
    const night = game.buildProgress();
    run(game, 3);
    expect(game.buildProgress()).toBe(night); // nachts ruht die Baustelle

    finish(game);
    expect(game.state.workshop.level).toBe(2);
    expect(game.workplaces).toBe(4);
    expect(game.storageCapacity).toBe(260);
    run(game, 24);
    expect(builders()).toHaveLength(0);
    expect(game.hire('geselle')).toBeNull();
    expect(game.craftsmen.map((a) => a.slot).sort()).toEqual([0, 1, 2]);
    expect(game.state.log.some((entry) => entry.text.includes('jetzt eine Tischlerei'))).toBe(true);
  });

  it('schaltet mit der Ausstattung neue Waren frei', () => {
    const game = Game.create(world);
    rich(game);
    expect(game.install('leimkueche')).toMatch(/erst in die Tischlerei/);
    expect(game.install('schnitzbank')).toBeNull();
    expect(game.install('holzschuppen')).toMatch(/schon gebaut/);
    finish(game);
    expect(game.state.workshop.fittings).toEqual(['schnitzbank']);
    expect(game.addOrder('holzgeschirr', 2)).toBeNull();

    expect(game.install('holzschuppen')).toBeNull();
    finish(game);
    expect(game.storageCapacity).toBe(240);
    expect(game.freeSlots).toBe(0);
    expect(game.install('spannsaege')).toMatch(/Ausbau schafft Platz/);

    game.state.orders = [];
    game.setOffer('holzgeschirr', false);
    game.addOrder('holzgeschirr', 1);
    game.state.storage.kiefernholz = 3;
    game.craftsmen.forEach((a) => (a.job = null));
    const before = game.state.storage.holzgeschirr;
    runUntil(game, 9);
    runUntil(game, 13.5);
    expect(game.state.storage.holzgeschirr).toBe(before + 6);

    game.uninstall('holzschuppen');
    expect(game.freeSlots).toBe(1);
    expect(game.install('spannsaege')).toBeNull();
    finish(game);
    expect(game.hoursFor('bretter')).toBeCloseTo(1.125);
  });

  it('meldet fehlende Ausstattung als Grund für den Stillstand', () => {
    const game = Game.create(world);
    game.state.orders = [];
    game.state.workshop.fittings.push('leimkueche');
    game.addOrder('truhe', 0);
    game.state.workshop.fittings = [];
    game.craftsmen.forEach((a) => (a.job = null));
    expect(game.workshopStatus().problem).toEqual({ short: 'Ausstattung fehlt', text: 'Es fehlt die Ausstattung: Leimküche.' });
  });

  it('kommt bis zur Meisterschreinerei mit sechs Arbeitsplätzen', () => {
    const game = Game.create(world);
    rich(game);
    game.upgrade();
    finish(game);
    rich(game);
    expect(game.upgrade()).toBeNull();
    finish(game);
    expect(game.stage.name).toBe('Meisterschreinerei');
    expect(game.workplaces).toBe(6);
    expect(game.upgrade()).toMatch(/voll ausgebaut/);
    for (let i = 0; i < 4; i++) game.hire(i % 2 ? 'lehrling' : 'geselle');
    expect(game.craftsmen).toHaveLength(6);
    runUntil(game, 10);
    expect(game.craftsmen.every((a) => a.node === game.nav.yard[['hobelbank', 'saegebock', 'halle1', 'halle2', 'tisch', 'stapel'][a.slot]] || a.inside)).toBe(true);
  });
});

describe('Karren', () => {
  it('prüft Lager und Tragkraft', () => {
    const game = Game.create(world);
    expect(game.dispatch({ sell: {}, buy: {} })).not.toBeNull();
    expect(game.dispatch({ sell: { schrank: 1 }, buy: {} })).toMatch(/Lager/);
    expect(game.dispatch({ sell: {}, buy: { kiefernholz: CART_CAPACITY } })).toMatch(/schwer/);
  });

  it('bringt Ware zum Markt, verkauft sie und kommt mit dem Einkauf zurück', () => {
    const game = Game.create(world);
    game.state.orders = [];
    game.state.storage.schemel = 5;
    const money = game.state.money;
    expect(game.dispatch({ sell: { schemel: 5 }, buy: { kiefernholz: 4 } })).toBeNull();
    expect(game.state.storage.schemel).toBe(0);
    expect(game.dispatch({ sell: {}, buy: { kiefernholz: 1 } })).toMatch(/unterwegs/);

    const phases = new Set<string>();
    for (let i = 0; i < 8 * TICKS_PER_HOUR && game.state.trip; i++) {
      phases.add(game.state.trip.phase);
      game.tick();
    }
    expect([...phases]).toEqual(['wartet', 'laden', 'hin', 'handel', 'zurueck', 'abladen']);
    expect(game.state.trip).toBeNull();
    expect(game.state.storage.kiefernholz).toBe(6 + 4);
    expect(game.state.money).toBeGreaterThan(money);
    expect(game.state.market.schemel).toBeGreaterThan(GOOD.schemel.target);
    expect(game.state.cart.attached).toBe(false);
  });

  it('meldet Fahrweg und Fortschritt der Fuhre', () => {
    const game = Game.create(world);
    expect(game.tripRoute()).toBeNull();
    expect(game.tripProgress()).toBe(0);
    game.dispatch({ sell: { bretter: 2 }, buy: {} });

    const planned = game.tripRoute()!;
    expect(planned.moving).toBe(false);
    expect(planned.length).toBeGreaterThan(20);

    let last = 0;
    let rolled = 0;
    while (game.state.trip) {
      const progress = game.tripProgress();
      expect(progress).toBeGreaterThanOrEqual(last - 1e-9);
      last = progress;
      const route = game.tripRoute();
      if (route?.moving) {
        rolled++;
        expect(route.traveled).toBeLessThanOrEqual(route.length + 1e-6);
      }
      if (game.state.trip.phase === 'handel') expect(route?.moving).toBe(false);
      game.tick();
    }
    expect(rolled).toBeGreaterThan(100);
    expect(last).toBeGreaterThan(0.95);
    expect(game.tripRoute()).toBeNull();
  });

  it('wartet bei einem Befehl in der Nacht bis zum Morgen', () => {
    const game = Game.create(world);
    runUntil(game, 22);
    game.state.storage.bretter = 10;
    expect(game.dispatch({ sell: { bretter: 10 }, buy: {} })).toBeNull();
    runUntil(game, 5.5);
    expect(game.state.trip?.phase).toBe('wartet');
    runUntil(game, 12);
    expect(game.state.trip).toBeNull();
  });

  it('wiederholt den Dauerbefehl am nächsten Morgen', () => {
    const game = Game.create(world);
    game.state.orders = [];
    game.state.storage.schemel = 3;
    game.dispatch({ sell: { schemel: 3 }, buy: { kiefernholz: 2 }, daily: true });
    runUntil(game, 20);
    expect(game.state.trip).toBeNull();
    game.state.storage.schemel = 2;
    runUntil(game, 7.5);
    expect(game.state.trip?.cargo.schemel).toBe(2);
    expect(game.state.trip).not.toBeNull();
  });
});

describe('Spielstand', () => {
  it('ist reproduzierbar und übersteht Speichern und Laden', () => {
    const a = Game.create(world);
    const b = Game.create(world);
    run(a, 5);
    run(b, 5);
    expect(a.serialize()).toBe(b.serialize());

    const loaded = Game.load(world, a.serialize())!;
    expect(loaded).not.toBeNull();
    run(a, 30);
    run(loaded, 30);
    expect(loaded.serialize()).toBe(a.serialize());
    expect(Game.load(world, '{"version":0}')).toBeNull();
  });

  it('hält alle Bestände ganzzahlig und nicht negativ', () => {
    const game = Game.create(world);
    game.hire('lehrling');
    run(game, 60);
    for (const good of GOODS) {
      expect(Number.isInteger(game.state.storage[good.id])).toBe(true);
      expect(game.state.storage[good.id]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Rathaus und Ämter', () => {
  /** Alle Ratsmitglieder sind dir gewogen */
  const charm = (game: Game) => {
    for (const person of game.state.politics.persons) person.favour = 90;
  };
  /** Setzt dich in ein Amt, als wärst du gewählt */
  const install = (game: Game, office: keyof typeof OFFICE) => {
    const p = game.state.politics;
    for (const seat of p.seats) if (seat.holder === PLAYER) seat.holder = 'mollner';
    p.seats.find((seat) => seat.office === office)!.holder = PLAYER;
    p.highest = Math.max(p.highest, OFFICE[office].tier);
  };
  const seatOf = (game: Game, office: string) => game.state.politics.seats.findIndex((seat) => seat.office === office);

  it('setzt einen Rat mit sieben Sitzen ein, dessen Mitglieder in der Stadt leben', () => {
    const game = Game.create(world);
    const p = game.state.politics;
    expect(p.seats).toHaveLength(7);
    expect(voters(p)).toHaveLength(5);
    expect(game.state.agents.filter((a) => a.role === 'ratsherr')).toHaveLength(PERSONS.length);
    expect(game.office).toBeNull();
    expect(game.state.log.some((e) => e.text.includes('Brunnenmeisters aus'))).toBe(true);
  });

  it('lässt nur zu, wer die Leiter hinaufsteigt', () => {
    const game = Game.create(world);
    game.state.money = 5000;
    game.state.politics.reputation = 80;
    for (const seat of game.state.politics.seats) seat.election = game.day + 2;
    expect(game.canApply(seatOf(game, 'marktmeister'))).toMatch(/Brunnenmeister bewährt/);
    expect(game.canApply(seatOf(game, 'buergermeister'))).toMatch(/bewährt/);
    game.state.politics.highest = 2;
    // Für den Rat braucht es einen Fürsprecher
    for (const person of game.state.politics.persons) person.favour = 0;
    expect(game.canApply(seatOf(game, 'ratsherr'))).toMatch(/Fürsprecher/);
    charm(game);
    expect(game.canApply(seatOf(game, 'ratsherr'))).toBeNull();
    game.state.politics.reputation = 10;
    expect(game.canApply(seatOf(game, 'ratsherr'))).toMatch(/Ansehen/);
  });

  it('wählt dich, wenn der Rat dir gewogen ist, und zahlt dann Sold', () => {
    const game = Game.create(world);
    const index = seatOf(game, 'brunnenmeister');
    const fee = OFFICE.brunnenmeister.fee;
    const money = game.state.money;
    expect(game.apply(index)).toBeNull();
    expect(game.state.money).toBe(money - fee);
    expect(game.apply(index)).toMatch(/liegt dem Rat vor/);
    charm(game);
    expect(game.forecast(index).every((l) => l.choice === PLAYER)).toBe(true);
    const day = game.state.politics.seats[index].election;
    while (game.day < day || game.hours < 10.5) game.tick();
    expect(game.office?.id).toBe('brunnenmeister');
    expect(game.state.politics.highest).toBe(1);
    expect(game.state.politics.ballots.at(-1)!.winner).toBe(PLAYER);
    runUntil(game, 18.5);
    expect(game.dayBook(game.day).income.amt).toBe(OFFICE.brunnenmeister.salary);
  });

  it('lässt dich durchfallen, wenn niemand für dich ist', () => {
    const game = Game.create(world);
    const index = seatOf(game, 'brunnenmeister');
    game.apply(index);
    for (const person of game.state.politics.persons) person.favour = -80;
    const day = game.state.politics.seats[index].election;
    while (game.day < day || game.hours < 10.5) game.tick();
    expect(game.office).toBeNull();
    expect(game.state.politics.seats[index].applied).toBe(false);
    expect(game.state.politics.seats[index].election).toBe(day + OFFICE.brunnenmeister.term);
  });

  it('versammelt den Rat am Wahltag vor dem Rathaus', () => {
    const game = Game.create(world);
    const day = game.state.politics.seats[seatOf(game, 'brunnenmeister')].election;
    while (game.day < day || game.hours < 10.4) game.tick();
    const spots = new Set(game.rathausSpots);
    const there = game.state.agents.filter((a) => a.role === 'ratsherr' && spots.has(a.node) && !a.route);
    expect(there.length).toBeGreaterThanOrEqual(4);
  });

  it('gewinnt Gunst mit Gesprächen, Geschenken und Stücken aus der Werkstatt', () => {
    const game = Game.create(world);
    const grote = game.state.politics.persons.find((p) => p.id === 'grote')!;
    const before = grote.favour;
    expect(game.talk('grote')).toBeNull();
    expect(game.talk('grote')).toMatch(/heute schon/);
    expect(grote.favour).toBeGreaterThan(before);
    run(game, 24);
    const mid = grote.favour;
    expect(game.gift('grote')).toBeNull();
    expect(grote.favour).toBeGreaterThan(mid + 15);
    // Der Unbestechliche weist Geld zurück
    const lindow = game.state.politics.persons.find((p) => p.id === 'lindow')!;
    const honest = lindow.favour;
    game.gift('lindow');
    expect(lindow.favour).toBeLessThan(honest);
    // Ein Stück aus der Werkstatt, das er sich wünscht
    run(game, 24);
    const wish = grote.wish;
    game.state.storage[wish] = 1;
    const now = grote.favour;
    expect(game.present('grote')).toBeNull();
    expect(game.state.storage[wish]).toBe(0);
    expect(grote.favour).toBeGreaterThan(now + 10);
  });

  it('vergibt Aufträge der Stadt an Amtsträger und zahlt über dem Marktpreis', () => {
    const game = Game.create(world);
    install(game, 'brunnenmeister');
    runUntil(game, 6.5);
    runUntil(game, 6.5);
    const contract = game.state.politics.contract!;
    expect(contract).not.toBeNull();
    for (const id of Object.keys(contract.goods)) game.state.storage[id as keyof typeof GOOD] = 0;
    expect(game.deliver()).toMatch(/fehlt/);
    for (const [id, n] of Object.entries(contract.goods)) game.state.storage[id as keyof typeof GOOD] += n!;
    const value = Object.entries(contract.goods).reduce((sum, [id, n]) => sum + GOOD[id as keyof typeof GOOD].price * n!, 0);
    expect(contract.pay).toBeGreaterThan(value);
    const treasury = game.state.politics.treasury;
    const money = game.state.money;
    expect(game.deliver()).toBeNull();
    expect(game.state.money).toBe(money + contract.pay);
    expect(game.state.politics.treasury).toBe(treasury - contract.pay);
    expect(game.state.politics.contract).toBeNull();
  });

  it('bringt Anträge durch den Rat, die auf den Markt wirken', () => {
    const game = Game.create(world);
    expect(game.propose('zunftzwang')).toMatch(/Ratsherr/);
    install(game, 'ratsherr');
    charm(game);
    expect(game.propose('zunftzwang')).toBeNull();
    const eco = game.state.economy;
    expect(eco.edicts.map((e) => e.id)).toContain('zunftzwang');
    expect(economy.supplyFactor(eco, 'haendler', game.month)).toBeLessThan(0.5);
    expect(game.propose('holzzoll')).toMatch(/Tagen wieder/);
    // Nach Ablauf ist der Zunftzwang wieder aufgehoben
    run(game, 13 * 24);
    expect(eco.edicts.map((e) => e.id)).not.toContain('zunftzwang');
  });

  it('lässt den Kämmerer in die Stadtkasse greifen, bis die Prüfung es aufdeckt', () => {
    const game = Game.create(world);
    install(game, 'kaemmerer');
    const p = game.state.politics;
    const treasury = p.treasury;
    expect(game.embezzle(400)).toBeNull();
    expect(p.treasury).toBe(treasury - 400);
    expect(game.dayBook(game.day).income.stadtkasse).toBe(400);
    expect(p.suspicion).toBeGreaterThan(50);
    expect(game.embezzle(50)).toMatch(/morgen/);
    // Bücher glätten senkt den Verdacht
    const suspicion = p.suspicion;
    expect(game.cookBooks()).toBeNull();
    expect(p.suspicion).toBe(suspicion - 25);
    // Hoher Verdacht fliegt früher oder später auf
    p.suspicion = 100;
    p.taken = 400;
    for (let day = 0; day < 30 && p.ban < game.day; day++) run(game, 24);
    expect(p.ban).toBeGreaterThan(game.day);
    expect(game.office).toBeNull();
    expect(game.state.finance.journal.some((b) => b.category === 'strafe' && b.amount === -600)).toBe(true);
    expect(game.canApply(seatOf(game, 'brunnenmeister'))).toMatch(/verboten/);
  });

  it('kann Meister Wolter in den Bankrott treiben', () => {
    const game = Game.create(world);
    install(game, 'buergermeister');
    const p = game.state.politics;
    game.state.money = 5000;
    expect(game.inspect()).toBeNull();
    expect(game.audit()).toBeNull();
    expect(p.ruin).toBeGreaterThan(40);
    const wolterSeat = p.seats.findIndex((seat) => seat.holder === 'wolter');
    p.ruin = 90;
    run(game, 7 * 24);
    expect(game.audit()).toBeNull();
    expect(p.bankrupt).not.toBeNull();
    expect(economy.supplyFactor(game.state.economy, 'wolter', game.month)).toBe(0);
    expect(p.seats[wolterSeat].holder === 'wolter').toBe(false);
    expect(game.inspect()).toMatch(/bankrott/);
    // Nach 40 Tagen fängt er klein wieder an
    run(game, 41 * 24);
    expect(p.bankrupt).toBeNull();
    expect(game.state.economy.edicts.map((e) => e.id)).not.toContain('bankrott');
    expect(economy.supplyOf(game.state.economy, 'schemel', game.month).from.find((f) => f.supplier.id === 'wolter')!.amount).toBeGreaterThan(0);
  }, 20000);

  it('entfernt Angeklagte aus dem Amt und setzt eine Nachwahl an', () => {
    const game = Game.create(world);
    install(game, 'buergermeister');
    game.state.money = 5000;
    const p = game.state.politics;
    p.reputation = 100;
    const target = 'rabe';
    expect(game.accuseChance(target)).toBeGreaterThan(0.8);
    let tries = 0;
    while (p.seats.some((seat) => seat.holder === target) && tries++ < 10) {
      p.ready.anklage = 0;
      game.accuse(target);
    }
    const seat = p.seats.find((s) => s.office === 'marktmeister')!;
    expect(seat.holder).toBeNull();
    expect(seat.election).toBe(game.day + 2);
    expect(game.state.politics.persons.find((x) => x.id === target)!.away).toBeGreaterThan(game.day);
  });

  it('richtet den Rat in älteren Spielständen nachträglich ein', () => {
    const game = Game.create(world);
    run(game, 30);
    const old = JSON.parse(game.serialize());
    old.version = 4;
    delete old.politics;
    delete old.economy.edicts;
    old.agents = old.agents.filter((a: { role: string }) => a.role !== 'ratsherr');
    const loaded = Game.load(world, JSON.stringify(old))!;
    expect(loaded).not.toBeNull();
    expect(loaded.state.politics.seats).toHaveLength(7);
    expect(loaded.state.agents.filter((a) => a.role === 'ratsherr')).toHaveLength(PERSONS.length);
    expect(loaded.state.politics.seats.every((seat) => seat.election > loaded.day)).toBe(true);
    run(loaded, 48);
  });
});

describe('Wachstum der Stadt', () => {
  it('strebt bei vollen Märkten und gefüllter Stadtkasse nach Wohlstand, in der Not nicht', () => {
    const full = market.initialMarket();
    const good = growth.prosperityTarget({ stock: full, reference: (id) => GOOD[id].target, treasury: 2500, events: [], workshopLevel: 1 });
    const empty = { ...full };
    for (const g of GOODS) empty[g.id] = 0;
    const bad = growth.prosperityTarget({ stock: empty, reference: (id) => GOOD[id].target, treasury: 0, events: ['brand'], workshopLevel: 1 });
    expect(good.target).toBeGreaterThan(80);
    expect(bad.target).toBeLessThan(10);
    expect(growth.dailyPressure(good.target)).toBeGreaterThan(0.8);
    expect(growth.dailyPressure(bad.target)).toBeLessThan(0.1);
  });

  it('lässt mehr Einwohner mehr kaufen; Lieferanten wachsen halb so stark', () => {
    const eco = economy.initialEconomy();
    const stock = market.initialMarket();
    const before = economy.demandOf(stock, eco, 'schemel', 'Mai');
    const supply = economy.supplyOf(eco, 'bretter', 'Mai').total;
    const reference = economy.reference(eco, 'schemel', 'Mai');
    eco.town = 1.2;
    expect(economy.demandFactor(eco, 'schemel', 'Mai')).toBeCloseTo(1.2, 9);
    // Der Vorrat für den Grundpreis wächst mit: Bei gleichem Vorrat steigt der Preis, gekauft wird trotzdem mehr
    expect(economy.reference(eco, 'schemel', 'Mai')).toBeCloseTo(reference * 1.2, 9);
    expect(economy.demandOf(stock, eco, 'schemel', 'Mai')).toBeGreaterThan(before);
    expect(economy.supplyOf(eco, 'bretter', 'Mai').total / supply).toBeCloseTo(1.1, 5);
    expect(economy.reasons(eco, 'schemel', 'Mai').some((r) => r.includes('gewachsen'))).toBe(true);
  });

  it('bebaut Bauplätze mit Zimmerleuten, kauft Bauholz am Markt und bringt neue Familien', () => {
    const game = Game.create(world);
    const g = game.state.growth;
    expect(g.inhabitants).toBe(growth.BASE_INHABITANTS);
    const customers = game.customersPerDay;
    let started = false;
    for (let day = 0; day < 6; day++) {
      // die Stadt ist wohlhabend: Kasse voll, Stände gefüllt
      game.state.politics.treasury = 3000;
      for (const good of GOODS) game.state.market[good.id] = Math.max(game.state.market[good.id], game.reference(good.id));
      run(game, 24);
      if (g.sites.length > 0 && !started) {
        started = true;
        const site = g.sites[0];
        const builders = game.state.agents.filter((a) => a.site === site.plot);
        expect(builders).toHaveLength(2);
        expect(builders.every((a) => a.role === 'zimmermann' && game.nav.plotSpots[site.plot].includes(a.slot))).toBe(true);
      }
    }
    expect(started).toBe(true);
    expect(g.built.length).toBeGreaterThan(0);
    expect(g.inhabitants).toBeGreaterThan(growth.BASE_INHABITANTS);
    expect(game.state.economy.town).toBeCloseTo(g.inhabitants / growth.BASE_INHABITANTS, 9);
    expect(game.customersPerDay).toBeGreaterThan(customers);
    const plot = g.built[0];
    expect(game.state.agents.some((a) => a.role === 'buerger' && a.home === game.nav.plotDoors[plot])).toBe(true);
    expect(game.state.log.some((entry) => entry.text.startsWith('Richtfest'))).toBe(true);
    // Die Zimmerleute fertiger Häuser sind wieder fort
    run(game, 24);
    expect(game.state.agents.some((a) => a.site !== undefined && g.built.includes(a.site))).toBe(false);
    const status = game.townStatus();
    expect(status.built).toBe(g.built.length);
    expect(status.plots).toBe(world.plots.length);
  });

  it('wartet ohne Bauholz und meldet es in der Chronik', () => {
    const game = Game.create(world);
    const g = game.state.growth;
    g.pressure = 0.99; // morgen früh beginnt ein Haus
    game.state.politics.treasury = 3000;
    const noBoards = (hours: number) => {
      for (let i = 0; i < hours * TICKS_PER_HOUR; i++) {
        game.state.market.bretter = 0; // keine Bretter in der Stadt, auch die Sägemühle liefert keine
        game.state.economy.rates.saegemuehle.bretter = 0;
        game.tick();
      }
    };
    noBoards(48);
    expect(g.sites.length).toBeGreaterThan(0);
    const site = g.sites[0];
    expect(site.progress).toBe(0);
    expect(growth.lacking(site)).toBe(true);
    expect(game.state.log.some((entry) => entry.text.includes('wartet auf Baustoff') && entry.text.includes('Bretter'))).toBe(true);
    // Mit Brettern am Markt geht es weiter
    game.state.market.bretter = 60;
    game.state.economy.rates.saegemuehle.bretter = 20;
    run(game, 24);
    expect(site.progress).toBeGreaterThan(0);
  });

  it('übernimmt Spielstände der Fassung 5 ohne Neubauviertel', () => {
    const game = Game.create(world);
    run(game, 10);
    const old = JSON.parse(game.serialize());
    old.version = 5;
    old.nodes = game.nav.baseCount;
    delete old.growth;
    const loaded = Game.load(world, JSON.stringify(old))!;
    expect(loaded).not.toBeNull();
    expect(loaded.state.nodes).toBe(loaded.nav.x.length);
    expect(loaded.state.growth.inhabitants).toBe(growth.BASE_INHABITANTS);
    expect(loaded.state.log.at(-1)!.text).toMatch(/Neue Gasse/);
    // ein Stand mit fremder Knotenzahl passt weiterhin nicht
    old.nodes = game.nav.baseCount + 1;
    expect(Game.load(world, JSON.stringify(old))).toBeNull();
    run(loaded, 30);
  });
});
