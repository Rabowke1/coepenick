import { describe, expect, it } from 'vitest';
import { createLayout } from '../world/layout.js';
import { GOOD, GOODS } from './goods.ts';
import * as economy from './economy.ts';
import * as market from './market.ts';
import { DOOR } from './nav.ts';
import { CART_CAPACITY, Game, TICKS_PER_DAY, TICKS_PER_HOUR, dateOf, isWorkTime, monthOf } from './game.ts';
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
    const builders = () => game.state.agents.filter((a) => a.role === 'zimmermann');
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
