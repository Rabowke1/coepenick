// Oberfläche über der Szene: Kopfbalken mit Zeit und Kasse, Übersicht über
// Betrieb und Fuhrwerk, Chronik, Schilder über Gebäuden und Karren und die
// Fenster für Werkstatt und Markt.
//
// Der Aufbau eines Fensters wird nur neu geschrieben, wenn sich seine Gliederung
// ändert (anderer Reiter, neuer Auftrag, neues Gesinde). Zahlen und Balken
// laufen über data-Attribute und werden mehrmals je Sekunde nachgetragen – so
// verschwindet kein Knopf unter dem Mauszeiger.
import { GOOD, GOODS, RECIPE, RECIPES, weightOf, type Amounts, type GoodId, type RecipeId } from '../sim/goods.ts';
import * as economy from '../sim/economy.ts';
import * as market from '../sim/market.ts';
import {
  CART_CAPACITY, CATEGORIES, FINANCE_DAYS, HIRE, MARKET_CLOSE, MARKET_OPEN, POLICIES, SHOP_CLOSE, SHOP_GOODS, SHOP_OPEN,
  TICKS_PER_DAY, WORK_SHIFTS, clockOf, dateOf, isWorkTime, type Booking, type DayBook, type Game, type PricePolicy, type TripPhase,
} from '../sim/game.ts';
import { FITTING, FITTINGS, ROMAN, STAGES, type Cost, type FittingId } from '../sim/workshop.ts';
import { icon } from './icons.ts';
import './style.css';

export type Place = 'tischlerei' | 'markt' | 'finanzen';
/** Schilder in der Szene: die Gebäude und der Karren */
export type Anchor = Place | 'karren';
type Tab = 'auftraege' | 'lager' | 'gesinde' | 'karren' | 'ausbau';
type Value = string | number | boolean;

export interface Host {
  game(): Game;
  speed(): number;
  setSpeed(speed: number): void;
  newGame(): void;
  save(): void;
  /** Kamera zum Gebäude fliegen; beim ersten Mal merkt sie sich, wo sie stand */
  focus(place: Place): void;
  /** Kamera dorthin zurück, wo sie vor dem ersten focus() stand */
  unfocus(): void;
  /** Kamera an den Karren heften oder lösen */
  follow(on: boolean): void;
  following(): boolean;
  /** Nacht überspringen, mit Abblende */
  sleep(): void;
  autoSleep(): boolean;
  setAutoSleep(on: boolean): void;
}

const SPEEDS: [number, string, string][] = [
  [0, 'pause', 'Zeit anhalten (Leertaste)'],
  [1, 'lauf1', 'Gemächlich (1)'],
  [3, 'lauf2', 'Zügig (2)'],
  [10, 'lauf3', 'Im Flug (3)'],
];
const TABS: [Tab, string, string][] = [
  ['auftraege', 'buch', 'Aufträge'],
  ['lager', 'lager', 'Lager'],
  ['gesinde', 'person', 'Gesinde'],
  ['karren', 'karren', 'Karren'],
  ['ausbau', 'ausbau', 'Ausbau'],
];
/** Arbeitsstunden an einem Tag (zwei Schichten) – für die Bauzeit in Arbeitstagen */
const WORK_HOURS_PER_DAY = WORK_SHIFTS.reduce((sum, [from, to]) => sum + to - from, 0);
const ROLE_NAMES: Record<string, string> = { geselle: 'Geselle', lehrling: 'Lehrling', knecht: 'Knecht' };
const TRIP_SIGN: Record<TripPhase, string> = {
  wartet: 'wartet', laden: 'lädt auf', hin: 'zum Markt', handel: 'am Markt', zurueck: 'heimwärts', abladen: 'lädt ab',
};
const BINDINGS = ['t', 'w', 'off', 'on', 'hide', 'rot', 'class', 'tip'] as const;

const number = (n: number) => Math.round(n).toLocaleString('de-DE');
const duration = (hours: number) => `${Number.isInteger(hours) ? hours : `${Math.floor(hours)}½`} Std.`;
const listing = (amounts: Amounts) =>
  GOODS.filter((g) => (amounts[g.id] ?? 0) > 0).map((g) => `${amounts[g.id]} ${g.name}`).join(', ');
/** Menge je Tag, auf eine sinnvolle Stelle gerundet */
const amount = (n: number) => (n >= 10 ? number(Math.round(n)) : n >= 1 ? n.toFixed(1).replace('.', ',') : n.toFixed(2).replace('.', ','));

/** Verlaufslinie der Kurse als SVG; gestrichelt der Grundpreis. */
function chart(values: number[], base: number, width: number, height: number): string {
  const low = Math.min(base, ...values) * 0.92;
  const high = Math.max(base, ...values) * 1.08;
  const x = (i: number) => (values.length < 2 ? width : (i / (values.length - 1)) * (width - 3) + 1.5);
  const y = (v: number) => height - 1.5 - ((v - low) / (high - low)) * (height - 3);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values[values.length - 1];
  const tone = last > base * 1.12 ? 'hoch' : last < base * 0.88 ? 'tief' : '';
  return `<svg class="verlauf ${tone}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
    <line x1="0" x2="${width}" y1="${y(base).toFixed(1)}" y2="${y(base).toFixed(1)}" class="grund"/>
    ${values.length > 1 ? `<polyline points="${points}"/>` : ''}
    <circle cx="${x(values.length - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="2.2"/></svg>`;
}
const price = (cost: Cost) => [cost.money > 0 ? `${number(cost.money)} Gr.` : '', listing(cost.goods)].filter(Boolean).join(', ');

export class Interface {
  private root: HTMLElement;
  private signs = new Map<string, HTMLElement>();
  private overview: HTMLElement;
  private chronicle: HTMLElement;
  private window: HTMLElement;
  private toast: HTMLElement;
  private panel: Place | null = null;
  private tab: Tab = 'auftraege';
  private plan = { sell: {} as Amounts, buy: {} as Amounts, daily: false };
  /** im Marktfenster aufgeklappte Ware */
  private good: GoodId | null = null;
  /** Zeitraum der Posten im Kassenbuch, in Tagen */
  private period: 1 | 7 | 30 = 7;
  private structure = '';
  private logKey = '';
  private bound: { element: HTMLElement; kind: (typeof BINDINGS)[number]; key: string; last: Value | undefined }[] = [];
  private resume = 1;
  private toastTimer = 0;
  private armed = 0;
  private lastRefresh = 0;
  /** Abbau einer Ausstattung will zweimal geklickt sein */
  private armedRemoval: { id: string; until: number } | null = null;

  constructor(private host: Host) {
    this.root = document.getElementById('ui')!;
    this.root.innerHTML = `
      <div class="schilder">
        <button class="schild holz" data-anchor="tischlerei" data-do="open" data-arg="tischlerei" data-on="open.tischlerei" data-tip="ws.tip">
          ${icon('hobel')}Tischlerei<span class="warnung" data-hide="ws.ok">!</span><small data-t="ws.short" data-hide="ws.ok"></small></button>
        <button class="schild holz" data-anchor="markt" data-do="open" data-arg="markt" data-on="open.markt">${icon('markt')}Markt</button>
        <button class="schild holz fuhre" data-anchor="karren" data-do="cart-order" title="Befehle für den Karren">${icon('karren')}<span data-t="cs.text"></span></button>
      </div>
      <header class="leiste holz">
        <div class="wappen"><span class="name">Coepenick</span><span class="unter">Tischlerei an der Langen Gasse</span></div>
        <div class="mitte">
          <div class="tafel pergament" title="Tageszeit">
            <div class="sonnenuhr"><div class="scheibe" data-rot="dial"></div></div>
            <b data-t="clock"></b>
            <div class="zeilen"><span data-t="date"></span><small data-t="phase"></small></div>
          </div>
          <div class="tempo" role="group" aria-label="Geschwindigkeit">
            ${SPEEDS.map(([speed, name, title]) => `<button data-do="speed" data-arg="${speed}" data-on="speed.${speed}" title="${title}" aria-label="${title}">${icon(name)}</button>`).join('')}
            <button class="morgen" data-do="sleep" data-off="sleep.off" data-tip="sleep.tip" aria-label="Bis zum Morgen">${icon('mond')}</button>
          </div>
        </div>
        <button class="tafel pergament kasse" data-do="open" data-arg="finanzen" data-on="open.finanzen" title="Kassenbuch öffnen">${icon('muenze')}<b data-t="money"></b><div class="zeilen"><span>Groschen</span><small data-t="wages"></small></div></button>
        <div class="menue">
          <button class="knopf blass nachtsprung" data-do="auto-sleep" data-on="sleep.auto" title="Ab 23 Uhr automatisch bis zum Morgen springen">${icon('mond')}<span data-t="sleep.auto.text"></span></button>
          <button class="knopf" data-do="save">Speichern</button>
          <button class="knopf" data-do="new">Neues Spiel</button>
        </div>
      </header>
      <aside class="uebersicht pergament">
        <header><h2>Übersicht</h2><button class="klein" data-do="overview-toggle" title="Übersicht ein- und ausklappen">${icon('auf')}</button></header>
        <ul class="liste">
          <li data-do="shop-show" title="Werkstatt zeigen und öffnen">${icon('hobel')}
            <div class="text"><b>Tischlerei</b><small data-t="ov.shop" data-class="ov.shop.tone"></small>
              <small data-t="ov.laden"></small>
              <small data-t="ov.build" data-hide="ov.nobuild"></small>
              <div class="balken gruen" data-hide="ov.nobuild"><i data-w="ov.build.fill"></i></div></div>
            <span class="warnung" data-hide="ws.ok">!</span></li>
          <li data-do="cart-order" title="Befehle für den Karren">${icon('karren')}
            <div class="text"><b>Karren</b><small data-t="ov.cart"></small><small data-t="ov.cargo" data-hide="ov.nocargo"></small>
              <div class="balken" data-hide="ov.notrip"><i data-w="ov.progress"></i></div></div>
            <button class="klein" data-do="cart-follow" data-on="ov.follow" title="Kamera folgt dem Karren" aria-label="Kamera folgt dem Karren">${icon('auge')}</button></li>
        </ul>
      </aside>
      <aside class="chronik pergament">
        <header><h2>Chronik</h2><button class="klein" data-do="log-toggle" title="Chronik ein- und ausklappen">${icon('ab')}</button></header>
        <ol></ol>
      </aside>
      <section class="fenster pergament" hidden></section>
      <div class="meldung" role="status" hidden></div>`;
    for (const sign of this.root.querySelectorAll<HTMLElement>('[data-anchor]')) this.signs.set(sign.dataset.anchor!, sign);
    this.overview = this.root.querySelector('.uebersicht')!;
    this.chronicle = this.root.querySelector('.chronik')!;
    this.window = this.root.querySelector('.fenster')!;
    this.toast = this.root.querySelector('.meldung')!;
    this.collect();

    this.root.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (!target || (target as HTMLButtonElement).disabled) return;
      this.act(target.dataset.do!, target.dataset.arg ?? '', event.shiftKey ? 5 : 1);
      this.update(true);
    });
    this.root.addEventListener('change', (event) => {
      const target = event.target as HTMLInputElement;
      if (target.dataset.check === 'daily') this.plan.daily = target.checked;
    });
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Space') {
        event.preventDefault();
        this.setSpeed(this.host.speed() === 0 ? this.resume : 0);
      } else if (event.key >= '1' && event.key <= '3') this.setSpeed(SPEEDS[Number(event.key)][0]);
      else if (event.key === 'n' || event.key === 'N') {
        if (this.host.game().canSleep) this.host.sleep();
        else this.flash(`Bis zum Morgen springen geht nach Ladenschluss (ab ${SHOP_CLOSE} Uhr).`);
      }
      else if (event.key === 'Escape') {
        this.host.follow(false);
        this.show(null);
      } else return;
      this.update(true);
    });
  }

  /** Öffnet das Fenster eines Gebäudes samt Kameraflug; null schließt es und fliegt zurück. */
  open(place: Place | null): void {
    this.show(place);
    this.update(true);
  }

  /**
   * Wechselt das Fenster. Öffnen fliegt zum Gebäude (fly = false: Kamera bleibt),
   * Schließen fliegt die Kamera dorthin zurück, wo sie vor dem Öffnen stand.
   */
  private show(place: Place | null, fly = true): void {
    const was = this.panel;
    this.panel = place;
    if (place && fly) this.host.focus(place);
    else if (!place && was) this.host.unfocus();
  }

  /** Meldung für ein paar Sekunden unter dem Kopfbalken. */
  flash(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast.hidden = true), 3600);
  }

  /** Setzt ein Schild an seinen Bildschirmort (in CSS-Pixeln). */
  anchor(key: Anchor, x: number, y: number, visible: boolean): void {
    const sign = this.signs.get(key)!;
    sign.style.display = visible ? '' : 'none';
    if (visible) sign.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%) translateY(-14px)`;
  }

  /** Jedes Bild aufrufen; schreibt nur, was sich geändert hat. */
  update(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastRefresh < 90) return;
    this.lastRefresh = now;
    const game = this.host.game();
    const s = game.state;

    const structure = [
      this.panel, this.tab,
      s.orders.map((o) => o.id).join(','),
      game.staff.map((a) => a.id).join(','),
      s.workshop.level, s.workshop.fittings.join(','), s.workshop.build ? `${s.workshop.build.kind}:${s.workshop.build.target}` : '',
      // Marktfenster: Verlaufslinien und Marktgeschehen werden neu gezeichnet, wenn sich etwas bewegt
      this.panel === 'markt'
        ? [this.good, game.month, s.economy.events.map((e) => e.id).join(','), GOODS.map((g) => Math.round(this.mid(game, g.id) * 4)).join(',')].join(';')
        : this.panel === 'finanzen' ? [this.period, game.day, s.finance.journal.length, s.finance.journal[s.finance.journal.length - 1]?.tick].join(';')
        : '',
    ].join('|');
    if (structure !== this.structure) {
      this.structure = structure;
      const scroll = this.window.querySelector('.blatt')?.scrollTop ?? 0;
      this.window.hidden = this.panel === null;
      this.window.innerHTML = this.panel === 'tischlerei' ? this.workshop(game) : this.panel === 'markt' ? this.marketplace(game)
        : this.panel === 'finanzen' ? this.finances(game) : '';
      const sheet = this.window.querySelector('.blatt');
      if (sheet) sheet.scrollTop = scroll;
      this.collect();
    }

    const logKey = `${s.log.length}:${s.log[s.log.length - 1]?.tick}`;
    if (logKey !== this.logKey) {
      this.logKey = logKey;
      this.chronicle.querySelector('ol')!.innerHTML = [...s.log].reverse().slice(0, 30).map((entry) => {
        const day = dateOf(Math.floor(entry.tick / TICKS_PER_DAY)).replace(/ \d+$/, '');
        return `<li class="${entry.tone}"><time>${day}, ${clockOf(entry.tick)}</time>${entry.text}</li>`;
      }).join('');
    }

    const values = this.values(game);
    for (const binding of this.bound) {
      const value = values[binding.key];
      if (value === binding.last) continue;
      binding.last = value;
      const { element } = binding;
      switch (binding.kind) {
        case 't': element.textContent = String(value ?? ''); break;
        case 'w': element.style.width = `${Math.max(0, Math.min(100, Number(value) || 0))}%`; break;
        case 'off': (element as HTMLButtonElement).disabled = Boolean(value); break;
        case 'on': element.setAttribute('aria-pressed', String(Boolean(value))); break;
        case 'hide': element.hidden = Boolean(value); break;
        case 'rot': element.style.transform = `rotate(${value}deg)`; break;
        case 'class': element.className = String(value ?? ''); break;
        case 'tip': element.title = String(value ?? ''); break;
      }
    }
  }

  private collect(): void {
    this.bound = [];
    for (const kind of BINDINGS) {
      for (const element of this.root.querySelectorAll<HTMLElement>(`[data-${kind}]`)) {
        this.bound.push({ element, kind, key: element.dataset[kind]!, last: undefined });
      }
    }
  }

  private setSpeed(speed: number): void {
    if (speed > 0) this.resume = speed;
    this.host.setSpeed(speed);
  }

  // ------------------------------------------------------------ Befehle

  private act(name: string, arg: string, step: number): void {
    const game = this.host.game();
    const order = game.state.orders.find((o) => o.id === Number(arg));
    switch (name) {
      case 'speed': this.setSpeed(Number(arg)); break;
      case 'save': this.host.save(); this.flash('Spielstand gesichert.'); break;
      case 'new':
        if (performance.now() < this.armed) {
          this.armed = 0;
          this.plan = { sell: {}, buy: {}, daily: false };
          this.host.newGame();
        } else {
          this.armed = performance.now() + 4000;
          this.flash('Noch einmal klicken, um von vorn zu beginnen – der Spielstand geht verloren.');
        }
        break;
      case 'open': this.show(this.panel === arg ? null : (arg as Place), arg !== 'finanzen'); break;
      case 'sleep': this.host.sleep(); break;
      case 'auto-sleep':
        this.host.setAutoSleep(!this.host.autoSleep());
        this.flash(this.host.autoSleep() ? 'Ab 23 Uhr geht es automatisch zum nächsten Morgen.' : 'Die Nacht läuft wieder in voller Länge.');
        break;
      case 'period': this.period = Number(arg) as 1 | 7 | 30; break;
      case 'offer': game.setOffer(arg as GoodId, !game.offered(arg as GoodId)); break;
      case 'policy': game.setPolicy(arg as PricePolicy); break;
      case 'ware': this.good = this.good === arg ? null : (arg as GoodId); break;
      case 'shop-show': this.show('tischlerei'); break;
      case 'cart-order': // Befehle für den Karren: Die Kamera bleibt, wo sie ist (etwa am fahrenden Karren)
        this.tab = 'karren';
        this.show('tischlerei', false);
        break;
      case 'cart-follow': this.host.follow(!this.host.following()); break;
      case 'overview-toggle': this.overview.classList.toggle('zu'); break;
      case 'close': this.show(null); break;
      case 'tab': this.tab = arg as Tab; break;
      case 'log-toggle': this.chronicle.classList.toggle('zu'); break;

      case 'order-add': this.report(game.addOrder(arg as RecipeId, step === 5 ? 5 : 1)); break;

      case 'upgrade': this.report(game.upgrade()); break;
      case 'install': this.report(game.install(arg as FittingId)); break;
      case 'uninstall':
        if (this.armedRemoval?.id === arg && performance.now() < this.armedRemoval.until) {
          this.armedRemoval = null;
          game.uninstall(arg as FittingId);
        } else {
          this.armedRemoval = { id: arg, until: performance.now() + 4000 };
          this.flash(`Noch einmal klicken, um ${FITTING[arg as FittingId].name} abzubauen – ohne Erstattung.`);
        }
        break;
      case 'order-more': if (order && order.total > 0) game.setOrderTotal(order.id, order.total + step); break;
      case 'order-less': if (order && order.total > 0) game.setOrderTotal(order.id, Math.max(order.done + 1, order.total - step)); break;
      case 'order-endless': if (order) game.setOrderTotal(order.id, order.total === 0 ? order.done + 1 : 0); break;
      case 'order-up': game.moveOrder(Number(arg), -1); this.structure = ''; break;
      case 'order-down': game.moveOrder(Number(arg), 1); this.structure = ''; break;
      case 'order-remove': game.removeOrder(Number(arg)); break;

      case 'hire': this.report(game.hire(arg as 'geselle' | 'lehrling')); break;
      case 'dismiss': game.dismiss(Number(arg)); break;

      case 'plan': {
        const [list, id, change] = arg.split(':') as ['sell' | 'buy', GoodId, string];
        const amounts = this.plan[list];
        const limit = list === 'sell' ? game.state.storage[id] : Math.floor(CART_CAPACITY / GOOD[id].weight);
        const next = change === 'all' ? limit : (amounts[id] ?? 0) + Number(change) * step;
        amounts[id] = Math.max(0, Math.min(limit, next));
        break;
      }
      case 'dispatch': {
        const error = game.dispatch(this.plan);
        this.report(error);
        if (!error) {
          this.plan = { sell: {}, buy: {}, daily: false };
          this.structure = '';
        }
        break;
      }
      case 'daily-cancel': game.cancelDaily(); break;
    }
  }

  private report(error: string | null): void {
    if (error) this.flash(error);
  }

  // ------------------------------------------------------------ Werte

  private values(game: Game): Record<string, Value> {
    const s = game.state;
    const hours = game.hours;
    const speed = this.host.speed();
    const v: Record<string, Value> = {
      clock: clockOf(s.tick),
      date: dateOf(game.day),
      phase: (hours < 4.5 || hours >= 21.5 ? 'Nacht' : hours < MARKET_OPEN ? 'Morgengrauen' : isWorkTime(hours) ? 'Arbeitszeit'
        : hours < WORK_SHIFTS[1][0] ? 'Mittagsruhe' : 'Feierabend') + (speed === 0 ? ' · Zeit steht' : ''),
      dial: Math.round((hours - 12) * 15),
      money: number(s.money),
      wages: `Löhne ${game.wages} am Abend`,
      'open.tischlerei': this.panel === 'tischlerei',
      'open.markt': this.panel === 'markt',
      'open.finanzen': this.panel === 'finanzen',
      'sleep.off': !game.canSleep,
      'sleep.tip': game.canSleep ? 'Bis zum nächsten Morgen (N)' : `Bis zum Morgen springen geht nach Ladenschluss (ab ${SHOP_CLOSE} Uhr)`,
      'sleep.auto': this.host.autoSleep(),
      'sleep.auto.text': this.host.autoSleep() ? 'Nachtsprung: an' : 'Nachtsprung: aus',
    };
    for (const [value] of SPEEDS) v[`speed.${value}`] = speed === value;
    this.overviewValues(game, v);
    if (this.panel === 'markt') this.marketValues(game, v);
    if (this.panel === 'finanzen') this.financeValues(game, v);
    if (this.panel === 'tischlerei') {
      for (const [tab] of TABS) v[`tab.${tab}`] = this.tab === tab;
      if (this.tab === 'auftraege') this.orderValues(game, v);
      if (this.tab === 'lager') this.storageValues(game, v);
      if (this.tab === 'gesinde') this.staffValues(game, v);
      if (this.tab === 'karren') this.cartValues(game, v);
      if (this.tab === 'ausbau') this.upgradeValues(game, v);
    }
    return v;
  }

  /** Zustand von Werkstatt und Fuhrwerk – für Übersicht, Schilder und Warnzeichen. */
  private overviewValues(game: Game, v: Record<string, Value>): void {
    const hours = game.hours;
    const shop = game.workshopStatus();
    v['ws.ok'] = shop.problem === null;
    v['ws.short'] = shop.problem?.short ?? '';
    v['ws.long'] = shop.problem ? `Die Werkstatt steht still. ${shop.problem.text}` : '';
    v['ws.tip'] = shop.problem ? `Die Werkstatt steht still. ${shop.problem.text}` : 'Tischlerei öffnen';
    v['ov.shop'] = shop.problem ? `steht still · ${shop.problem.text}`
      : !isWorkTime(hours) ? (hours >= 12 && hours < 13 ? 'Mittagsruhe' : 'Feierabend')
      : shop.working === 0 ? 'nimmt die Arbeit auf'
      : `${shop.working} von ${shop.craftsmen} bei der Arbeit`;
    v['ov.shop.tone'] = shop.problem ? 'schlecht' : '';
    const today = game.state.shop.today;
    v['ov.laden'] = game.shopOpen
      ? `Laden offen · heute ${today.visitors} ${today.visitors === 1 ? 'Kunde' : 'Kunden'} · ${number(today.income)} Gr.`
      : `Laden zu · öffnet um ${SHOP_OPEN} Uhr`;
    const build = game.state.workshop.build;
    v['ov.nobuild'] = build === null;
    v['ov.build'] = build ? `im Bau: ${this.buildName(build.kind, build.target)} · ${Math.floor(game.buildProgress() * 100)} %` : '';
    v['ov.build.fill'] = game.buildProgress() * 100;

    const trip = game.state.trip;
    const loaded = trip !== null && weightOf(trip.cargo) > 0;
    v['ov.cart'] = `${game.carter?.name ?? 'Der Knecht'} ${game.tripStatus()}`;
    v['ov.cargo'] = loaded ? `geladen: ${listing(trip.cargo)}` : game.state.daily ? 'Dauerbefehl: jeden Morgen um sieben' : '';
    v['ov.nocargo'] = !loaded && !game.state.daily;
    v['ov.notrip'] = trip === null;
    v['ov.progress'] = game.tripProgress() * 100;
    v['ov.follow'] = this.host.following();
    v['cs.text'] = trip ? TRIP_SIGN[trip.phase] : '';
  }

  private buildName(kind: 'stufe' | 'ausstattung', target: number | string): string {
    return kind === 'stufe' ? `${STAGES[(target as number) - 1].name} (Stufe ${ROMAN[target as number]})` : FITTING[target as FittingId].name;
  }

  private upgradeValues(game: Game, v: Record<string, Value>): void {
    const ws = game.state.workshop;
    const build = ws.build;
    v['b.fill'] = game.buildProgress() * 100;
    v['b.text'] = build ? `${Math.floor(game.buildProgress() * 100)} % · ${isWorkTime(game.hours) ? 'die Zimmerleute sind bei der Arbeit' : 'die Baustelle ruht bis zum Morgen'}` : '';
    const next = STAGES[ws.level];
    if (next) {
      const lacking = game.lacking(next.cost);
      v['up.off'] = build !== null || lacking !== null;
      v['up.note'] = build ? 'Erst muss der laufende Bau fertig werden.' : lacking ?? 'Alles beisammen – die Zimmerleute können anfangen.';
      v['up.tone'] = !build && lacking ? 'hinweis schlecht' : 'hinweis';
    }
    for (const fitting of FITTINGS) {
      const lacking = game.lacking(fitting.cost);
      v[`f.off.${fitting.id}`] = build !== null || lacking !== null || game.freeSlots <= 0;
      v[`f.note.${fitting.id}`] = build ? '' : game.freeSlots <= 0 ? 'kein Platz frei' : lacking ?? '';
    }
    v['slots'] = `${ws.fittings.length} von ${game.stage.slots} Plätzen belegt`;
  }

  private marketValues(game: Game, v: Record<string, Value>): void {
    const stock = game.state.market;
    v['m.open'] = game.marketOpen
      ? `Der Markt ist geöffnet, bis ${MARKET_CLOSE} Uhr.`
      : `Der Markt ruht. Die Stände öffnen um ${MARKET_OPEN} Uhr.`;
    const eco = game.state.economy;
    const month = game.month;
    for (const good of GOODS) {
      const trend = game.trend(good.id);
      v[`m.stock.${good.id}`] = Math.round(stock[good.id]);
      v[`m.sell.${good.id}`] = game.sellPrice(good.id);
      v[`m.buy.${good.id}`] = game.buyPrice(good.id);
      v[`m.trend.${good.id}`] = trend > 0 ? '▲ begehrt' : trend < 0 ? '▼ reichlich' : 'üblicher Preis';
      v[`m.tone.${good.id}`] = trend > 0 ? 'pfeil-hoch' : trend < 0 ? 'pfeil-runter' : '';
    }
    const id = this.good;
    if (id) {
      const supply = economy.supplyOf(eco, id, month);
      const demand = economy.demandOf(stock, eco, id, month);
      v['m.d.supply'] = supply.total > 0.05 ? `etwa ${amount(supply.total)} Stück am Tag` : 'kaum etwas';
      for (const { supplier, amount: n } of supply.from) v[`m.d.from.${supplier.id}`] = amount(n);
      v['m.d.demand'] = `etwa ${amount(demand)} Stück am Tag`;
      const y = eco.yesterday;
      v['m.d.yesterday'] = y.made[id] + y.used[id] > 0
        ? `Gestern kamen ${amount(y.made[id])} Stück auf den Markt, ${amount(y.used[id])} wurden gekauft.`
        : 'Gestern wurde nichts gehandelt.';
      const gap = demand - supply.total;
      v['m.d.balance'] = Math.abs(gap) < Math.max(0.15, demand * 0.12)
        ? 'Angebot und Nachfrage halten sich die Waage.'
        : gap > 0 ? 'Die Stadt kauft mehr, als geliefert wird – der Preis zieht an, solange niemand nachliefert.'
        : 'Es wird mehr geliefert, als die Stadt kauft – der Preis gibt nach.';
    }
  }

  private mid(game: Game, id: GoodId): number {
    return market.midPrice(game.state.market, id, game.reference(id));
  }

  private orderValues(game: Game, v: Record<string, Value>): void {
    for (const order of game.state.orders) {
      const running = game.state.agents.filter((a) => a.job?.order === order.id).length;
      const locked = !game.unlocked(order.recipe);
      v[`o.total.${order.id}`] = order.total === 0 ? '∞' : order.total;
      v[`o.endless.${order.id}`] = order.total === 0;
      v[`o.fixed.${order.id}`] = order.total === 0;
      v[`o.state.${order.id}`] = (order.total === 0 ? `${order.done} gefertigt` : `${order.done} von ${order.total} fertig`)
        + (running > 0 ? ' · in Arbeit' : '') + (locked ? ` · braucht ${FITTING[RECIPE[order.recipe].needs!].name}` : '');
    }
  }

  private storageValues(game: Game, v: Record<string, Value>): void {
    for (const good of GOODS) v[`s.${good.id}`] = game.state.storage[good.id];
    v['s.text'] = `${game.storageWeight} / ${game.storageCapacity}`;
    v['s.fill'] = (game.storageWeight / game.storageCapacity) * 100;
    const shop = game.state.shop;
    for (const id of SHOP_GOODS) {
      v[`s.offer.${id}`] = game.offered(id);
      v[`s.offer.text.${id}`] = game.offered(id) ? 'im Laden' : 'nur Karren';
      v[`s.price.${id}`] = `${game.shopPrice(id)} Gr.`;
    }
    for (const policy of Object.keys(POLICIES)) v[`s.policy.${policy}`] = shop.policy === policy;
    v['s.policy.note'] = `Ladenpreise ${POLICIES[shop.policy].note}. Etwa ${Math.round(game.customersPerDay)} Kunden am Tag.`;
    const day = game.shopOpen || !shop.yesterday ? shop.today : shop.yesterday;
    const missed = GOODS.filter((g) => (day.missed[g.id] ?? 0) > 0).map((g) => g.name);
    v['s.today'] = `${game.shopOpen ? 'Heute' : 'Zuletzt'}: ${day.visitors} ${day.visitors === 1 ? 'Kunde' : 'Kunden'}, ${day.served} gekauft, ${number(day.income)} Gr. eingenommen.`
      + (missed.length > 0 ? ` Vergeblich gefragt nach: ${missed.join(', ')}.` : '');
  }

  private staffValues(game: Game, v: Record<string, Value>): void {
    for (const agent of game.staff) {
      v[`w.status.${agent.id}`] = game.workerStatus(agent);
      v[`w.progress.${agent.id}`] = agent.job ? (agent.job.progress / agent.job.need) * 100 : 0;
      v[`w.idle.${agent.id}`] = !agent.job;
    }
    const places = game.workplaces;
    const full = game.craftsmen.length >= places;
    v['hire.geselle'] = full || game.state.money < HIRE.geselle.fee;
    v['hire.lehrling'] = full || game.state.money < HIRE.lehrling.fee;
    v['hire.note'] = full
      ? `Alle ${places} Arbeitsplätze sind besetzt.${game.state.workshop.level < STAGES.length ? ' Ein Ausbau der Werkstatt schafft Platz.' : ''}`
      : `Noch ${places - game.craftsmen.length} von ${places} Arbeitsplätzen frei.`;
  }

  private cartValues(game: Game, v: Record<string, Value>): void {
    const s = game.state;
    const { sell, buy } = this.plan;
    for (const good of GOODS) {
      sell[good.id] = Math.min(sell[good.id] ?? 0, s.storage[good.id]);
      v[`p.sell.${good.id}`] = sell[good.id]!;
      v[`p.buy.${good.id}`] = buy[good.id] ?? 0;
      const arrow = { 1: ' ▲', 0: '', '-1': ' ▼' }[game.trend(good.id)];
      v[`p.stock.${good.id}`] = `${s.storage[good.id]} im Lager · ${game.sellPrice(good.id)} Gr.${arrow}`;
      v[`p.cost.${good.id}`] = `${s.storage[good.id]} im Lager · ${game.buyPrice(good.id)} Gr.${arrow}`;
      v[`p.none.${good.id}`] = s.storage[good.id] === 0;
    }
    v['p.nothing'] = GOODS.some((g) => s.storage[g.id] > 0);
    const out = weightOf(sell);
    const back = weightOf(buy);
    v['p.out'] = `${out} / ${CART_CAPACITY}`;
    v['p.out.fill'] = (out / CART_CAPACITY) * 100;
    v['p.back'] = `${back} / ${CART_CAPACITY}`;
    v['p.back.fill'] = (back / CART_CAPACITY) * 100;

    // Schätzung mit den Preisen von jetzt; jedes Stück drückt den Preis
    const { income, cost } = game.quote(sell, buy);
    v['p.estimate'] = out + back === 0
      ? 'Wähle, was der Knecht zum Markt bringen und was er mitbringen soll.'
      : `Voraussichtlich ${number(income)} Gr. Erlös, ${number(cost)} Gr. für den Einkauf.`;

    const trip = s.trip;
    v['p.status'] = `${game.carter?.name ?? 'Der Knecht'} ${game.tripStatus()}.`;
    v['p.cargo'] = trip && weightOf(trip.cargo) > 0 ? `Auf dem Karren: ${listing(trip.cargo)}.` : '';
    v['p.busy'] = trip !== null || out + back === 0 || out > CART_CAPACITY || back > CART_CAPACITY;
    v['p.go'] = trip ? 'Karren ist unterwegs' : 'Karren losschicken';
    v['p.daily'] = s.daily
      ? `Jeden Morgen um sieben: ${[listing(s.daily.sell) && `${listing(s.daily.sell)} verkaufen`, listing(s.daily.buy) && `${listing(s.daily.buy)} kaufen`].filter(Boolean).join(', ')}.`
      : '';
    v['p.nodaily'] = s.daily === null;
  }

  // ------------------------------------------------------------ Aufbau

  private frame(title: string, subtitle: string, body: string): string {
    return `<header><h1>${title}</h1><small>${subtitle}</small>
      <button class="schliessen" data-do="close" title="Schließen (Esc)" aria-label="Schließen">${icon('zu')}</button></header>${body}`;
  }

  private workshop(game: Game): string {
    const tabs = TABS.map(([tab, image, label]) =>
      `<button data-do="tab" data-arg="${tab}" data-on="tab.${tab}">${icon(image)}${label}</button>`).join('');
    const sheet = {
      auftraege: () => this.orders(game), lager: () => this.storage(), gesinde: () => this.staff(game), karren: () => this.cart(),
      ausbau: () => this.upgrades(game),
    }[this.tab]();
    const stage = game.stage;
    return this.frame(stage.name, `Stufe ${ROMAN[stage.level]}`, `<nav class="reiter">${tabs}</nav><div class="blatt">${sheet}</div>`);
  }

  private orders(game: Game): string {
    const rows = game.state.orders.map((order) => {
      const recipe = RECIPE[order.recipe];
      const id = order.id;
      return `<li>${icon(recipe.output)}
        <div class="text"><b>${recipe.name}</b><small data-t="o.state.${id}"></small></div>
        <div class="zaehler">
          <button class="klein" data-do="order-less" data-arg="${id}" data-off="o.fixed.${id}" title="weniger">−</button>
          <output data-t="o.total.${id}"></output>
          <button class="klein" data-do="order-more" data-arg="${id}" data-off="o.fixed.${id}" title="mehr (Umschalt: 5)">+</button>
          <button class="klein" data-do="order-endless" data-arg="${id}" data-on="o.endless.${id}" title="Dauerauftrag">∞</button>
        </div>
        <div class="zaehler">
          <button class="klein" data-do="order-up" data-arg="${id}" title="vorziehen">${icon('auf')}</button>
          <button class="klein" data-do="order-down" data-arg="${id}" title="zurückstellen">${icon('ab')}</button>
          <button class="klein" data-do="order-remove" data-arg="${id}" title="streichen">${icon('zu')}</button>
        </div></li>`;
    }).join('');
    const recipes = RECIPES.map((recipe) => {
      const open = game.unlocked(recipe.id);
      const needs = recipe.needs ? FITTING[recipe.needs] : null;
      return `<button class="rezept${open ? '' : ' gesperrt'}" data-do="order-add" data-arg="${recipe.id}"
          title="${open ? 'Auftrag anlegen (Umschalt: 5 Stück)' : `Braucht ${needs!.name} (Reiter Ausbau)`}">
        ${icon(recipe.output)}<b>${recipe.amount > 1 ? `${recipe.amount} ` : ''}${GOOD[recipe.output].name}</b>
        <small>${listing(recipe.inputs)} · ${duration(game.hoursFor(recipe.id))}</small>
        ${open ? (recipe.master ? '<small class="meister">nur ein Geselle</small>' : '') : `<small class="schloss">braucht ${needs!.name}</small>`}
      </button>`;
    }).join('');
    return `
      <p class="warnzeile" data-hide="ws.ok"><span class="warnung">!</span><span data-t="ws.long"></span></p>
      <p>Das Gesinde arbeitet das Buch von oben nach unten ab: Jeder nimmt den ersten Auftrag, für den Material im Lager liegt. Wer nichts zu tun hat, bleibt im Haus.</p>
      <ul class="liste">${rows || '<li class="leer">Das Auftragsbuch ist leer – die Werkstatt ruht.</li>'}</ul>
      <h3>Neuer Auftrag</h3>
      <div class="rezepte">${recipes}</div>
      <p class="hinweis">Gearbeitet wird von ${WORK_SHIFTS[0][0]} bis ${WORK_SHIFTS[0][1]} und von ${WORK_SHIFTS[1][0]} bis ${WORK_SHIFTS[1][1]} Uhr. Nachts ruht die Werkstatt.</p>`;
  }

  private storage(): string {
    const rows = GOODS.map((good) => {
      const sold = SHOP_GOODS.includes(good.id);
      return `<li>${icon(good.id)}
        <div class="text"><b>${good.name}</b><small>je ${good.weight} Last${sold ? ` · im Laden <span data-t="s.price.${good.id}"></span>` : ''}</small></div>
        ${sold ? `<button class="klein breit angebot-knopf" data-do="offer" data-arg="${good.id}" data-on="s.offer.${good.id}" title="Im Laden anbieten oder dem Karren vorbehalten"><span data-t="s.offer.text.${good.id}"></span></button>` : ''}
        <span class="wert" data-t="s.${good.id}"></span></li>`;
    }).join('');
    const policies = (Object.entries(POLICIES) as [PricePolicy, (typeof POLICIES)[PricePolicy]][]).map(([id, policy]) =>
      `<button class="klein breit" data-do="policy" data-arg="${id}" data-on="s.policy.${id}">${policy.name}</button>`).join('');
    return `
      <div class="mass"><span>Lagerplatz</span><div class="balken gruen"><i data-w="s.fill"></i></div><span data-t="s.text"></span></div>
      <h3>Laden</h3>
      <p>Von ${SHOP_OPEN} bis ${SHOP_CLOSE} Uhr kommen Bürger in den Laden und kaufen fertige Ware aus dem Lager – Rohstoffe verkaufst du nur über den Karren.</p>
      <div class="preisstufe"><span>Preise</span>${policies}</div>
      <p class="hinweis" data-t="s.policy.note"></p>
      <p class="hinweis" data-t="s.today"></p>
      <h3>Bestand</h3>
      <ul class="liste">${rows}</ul>
      <p class="hinweis">Ist das Lager voll, bleibt die Arbeit liegen. Laden und Karren schaffen Platz.</p>`;
  }

  private staff(game: Game): string {
    const rows = game.staff.map((agent) => `<li>${icon(agent.role === 'knecht' ? 'karren' : 'person')}
        <div class="text"><b>${agent.name} <em>${ROLE_NAMES[agent.role]} · ${agent.wage} Gr. am Tag</em></b>
          <small data-t="w.status.${agent.id}"></small>
          ${agent.role === 'knecht' ? '' : `<div class="balken" data-hide="w.idle.${agent.id}"><i data-w="w.progress.${agent.id}"></i></div>`}
        </div>
        ${agent.role === 'knecht' ? '' : `<button class="knopf blass" data-do="dismiss" data-arg="${agent.id}">entlassen</button>`}</li>`).join('');
    const offer = (role: 'geselle' | 'lehrling', text: string) => `<button class="rezept" data-do="hire" data-arg="${role}" data-off="hire.${role}">
        ${icon('person')}<b>${HIRE[role].label} einstellen</b>
        <small>${HIRE[role].fee} Gr. Handgeld · ${HIRE[role].wage} Gr. am Tag</small><small>${text}</small></button>`;
    return `
      <ul class="liste">${rows}</ul>
      <h3>Neue Leute</h3>
      <div class="rezepte">${offer('geselle', 'beherrscht jedes Stück')}${offer('lehrling', 'langsamer, keine Truhen und Schränke')}</div>
      <p class="hinweis" data-t="hire.note"></p>
      <p class="hinweis">Der Lohn wird jeden Abend um ${WORK_SHIFTS[1][1]} Uhr ausgezahlt.</p>`;
  }

  private cart(): string {
    const stepper = (list: 'sell' | 'buy', good: GoodId) => `<div class="zaehler">
        <button class="klein" data-do="plan" data-arg="${list}:${good}:-1" title="weniger (Umschalt: 5)">−</button>
        <output data-t="p.${list}.${good}"></output>
        <button class="klein" data-do="plan" data-arg="${list}:${good}:1" title="mehr (Umschalt: 5)">+</button>
        ${list === 'sell' ? `<button class="klein breit" data-do="plan" data-arg="sell:${good}:all">alles</button>` : ''}
      </div>`;
    const selling = GOODS.map((good) => `<li data-hide="p.none.${good.id}">${icon(good.id)}
        <div class="text"><b>${good.name}</b><small data-t="p.stock.${good.id}"></small></div>${stepper('sell', good.id)}</li>`).join('');
    const buying = GOODS.filter((good) => good.purchase).map((good) => `<li>${icon(good.id)}
        <div class="text"><b>${good.name}</b><small data-t="p.cost.${good.id}"></small></div>${stepper('buy', good.id)}</li>`).join('');
    return `
      <p><span data-t="p.status"></span> <span data-t="p.cargo"></span></p>
      <h3>Zum Markt bringen</h3>
      <ul class="liste">${selling}<li class="leer" data-hide="p.nothing">Im Lager liegt nichts, was sich verkaufen ließe.</li></ul>
      <div class="mass"><span>Hinfahrt</span><div class="balken"><i data-w="p.out.fill"></i></div><span data-t="p.out"></span></div>
      <h3>Am Markt einkaufen</h3>
      <ul class="liste">${buying}</ul>
      <div class="mass"><span>Rückfahrt</span><div class="balken"><i data-w="p.back.fill"></i></div><span data-t="p.back"></span></div>
      <p class="hinweis" data-t="p.estimate"></p>
      <div class="fuss">
        <label><input type="checkbox" data-check="daily" ${this.plan.daily ? 'checked' : ''} />jeden Morgen um sieben wiederholen</label>
        <button class="knopf siegel" data-do="dispatch" data-off="p.busy" data-t="p.go"></button>
      </div>
      <div class="fuss" data-hide="p.nodaily"><p class="hinweis" style="flex:1" data-t="p.daily"></p>
        <button class="knopf blass" data-do="daily-cancel">Dauerbefehl aufheben</button></div>
      <p class="hinweis">Der Knecht fährt nur bei Tag: Aufbruch zwischen ${MARKET_OPEN} und 17 Uhr, sonst am nächsten Morgen.</p>`;
  }

  private upgrades(game: Game): string {
    const ws = game.state.workshop;
    const build = ws.build;
    const seals = STAGES.map((stage) => {
      const state = stage.level <= ws.level ? 'fertig' : build?.kind === 'stufe' && build.target === stage.level ? 'bau' : '';
      return `<div class="stufe ${state}"><span class="siegel">${ROMAN[stage.level]}</span><b>${stage.name}</b>
        <small>${stage.workplaces} Arbeitsplätze · Lager ${stage.storage} · ${stage.slots} Plätze für Ausstattung</small></div>`;
    }).join('<i class="kette"></i>');
    const running = build ? `<div class="bau">
        <b>Im Bau: ${this.buildName(build.kind, build.target)}</b>
        <div class="balken gruen"><i data-w="b.fill"></i></div><small data-t="b.text"></small></div>` : '';

    const next = STAGES[ws.level];
    const offer = next && !(build?.kind === 'stufe') ? `<div class="angebot">${icon('ausbau')}
        <div class="text"><b>Ausbau zur ${next.name}</b>
          <small>${next.look}.</small>
          <small>Kosten: ${price(next.cost)} · Bauzeit ${Math.round(next.hours / WORK_HOURS_PER_DAY)} Arbeitstage</small>
          <small data-t="up.note" data-class="up.tone"></small></div>
        <button class="knopf siegel" data-do="upgrade" data-off="up.off">Ausbauen</button></div>` : '';

    const groups = STAGES.map((stage) => {
      const rows = FITTINGS.filter((f) => f.stage === stage.level).map((fitting) => {
        const id = fitting.id;
        const installed = ws.fittings.includes(id);
        const building = build?.kind === 'ausstattung' && build.target === id;
        const locked = ws.level < fitting.stage;
        const action = installed
          ? `<button class="knopf blass" data-do="uninstall" data-arg="${id}" title="Abbauen gibt den Platz frei, ohne Erstattung">abbauen</button>`
          : building ? '<span class="marke">im Bau</span>'
          : locked ? `<span class="marke">ab Stufe ${ROMAN[fitting.stage]}</span>`
          : `<button class="knopf" data-do="install" data-arg="${id}" data-off="f.off.${id}">einbauen</button>`;
        const detail = installed ? '<small class="gut">eingebaut</small>'
          : `<small>${price(fitting.cost)} · ${fitting.hours} Std. Bauzeit</small>${locked || building ? '' : `<small class="schlecht" data-t="f.note.${id}"></small>`}`;
        return `<li class="${installed ? 'eingebaut' : locked ? 'zu' : ''}">${icon(id)}
          <div class="text"><b>${fitting.name}</b><small>${fitting.effect}</small>${detail}</div>${action}</li>`;
      }).join('');
      return `<h3>Stufe ${ROMAN[stage.level]} · ${stage.name}</h3><ul class="liste ausstattung">${rows}</ul>`;
    }).join('');

    return `
      <div class="stufen">${seals}</div>
      ${running}${offer}
      <p class="hinweis"><span data-t="slots"></span>. Jede Ausstattung steht sichtbar am Haus und schaltet eine Ware frei oder erleichtert eine Arbeit. Gebaut wird nur bei Tag, immer eins nach dem anderen.</p>
      ${groups}`;
  }

  private financeValues(game: Game, v: Record<string, Value>): void {
    v['f.money'] = `${number(game.state.money)} Groschen in der Kasse`;
    for (const period of [1, 7, 30]) v[`f.period.${period}`] = this.period === period;
  }

  /** Kassenbuch: Tagesbalken, Posten für einen Zeitraum und die letzten Buchungen. */
  private finances(game: Game): string {
    const today = game.day;
    const days = game.state.finance.days;
    const book = (day: number): DayBook => days.find((d) => d.day === day) ?? { day, income: {}, expenses: {} };
    const total = (part: DayBook['income']) => Object.values(part).reduce((sum: number, n) => sum + (n ?? 0), 0);
    const range = (count: number) => Array.from({ length: count }, (_, i) => book(today - count + 1 + i)).filter((d) => d.day >= 0);
    const summary = (label: string, list: DayBook[]) => {
      const income = list.reduce((sum, d) => sum + total(d.income), 0);
      const expenses = list.reduce((sum, d) => sum + total(d.expenses), 0);
      const result = income - expenses;
      return `<div class="summe"><span>${label}</span><b class="gut">+${number(income)}</b><b class="schlecht">−${number(expenses)}</b>
        <b class="${result >= 0 ? 'gut' : 'schlecht'}">${result >= 0 ? '+' : '−'}${number(Math.abs(result))}</b></div>`;
    };

    // Balken der letzten 14 Tage: oben Einnahmen, unten Ausgaben
    const shown = range(14);
    const peak = Math.max(1, ...shown.map((d) => Math.max(total(d.income), total(d.expenses))));
    const bars = shown.map((d) => {
      const income = total(d.income);
      const expenses = total(d.expenses);
      const label = dateOf(d.day).split(' ').slice(0, 2).join(' ');
      return `<div class="tag${d.day === today ? ' heute' : ''}" title="${dateOf(d.day)}: +${income} / −${expenses} Gr.">
        <div class="oben"><i style="height:${(income / peak) * 100}%"></i></div>
        <div class="unten"><i style="height:${(expenses / peak) * 100}%"></i></div>
        <small>${label.replace(/\.\s.*/, '.')}</small></div>`;
    }).join('');

    const period = range(this.period);
    const rows = CATEGORIES.map((category) => {
      const amount = period.reduce((sum, d) => sum + ((category.income ? d.income : d.expenses)[category.id] ?? 0), 0);
      return amount === 0 ? '' : `<li><div class="text"><b>${category.name}</b></div>
        <span class="wert ${category.income ? 'gut' : 'schlecht'}">${category.income ? '+' : '−'}${number(amount)}</span></li>`;
    }).join('') || '<li class="leer">Noch keine Buchungen in diesem Zeitraum.</li>';

    const entry = (b: Booking) => `<li><time>${dateOf(Math.floor(b.tick / TICKS_PER_DAY)).split(' ').slice(0, 2).join(' ')}, ${clockOf(b.tick)}</time>
        <div class="text">${b.text}</div><span class="wert ${b.amount >= 0 ? 'gut' : 'schlecht'}">${b.amount >= 0 ? '+' : '−'}${number(Math.abs(b.amount))}</span></li>`;
    const journal = game.state.finance.journal.slice(-30).reverse().map(entry).join('') || '<li class="leer">Noch keine Buchungen.</li>';
    const periods = ([[1, 'heute'], [7, '7 Tage'], [FINANCE_DAYS, `${FINANCE_DAYS} Tage`]] as const)
      .map(([n, label]) => `<button class="klein breit" data-do="period" data-arg="${n}" data-on="f.period.${n}">${label}</button>`).join('');

    return this.frame('Kassenbuch', 'Einnahmen und Ausgaben in Groschen', `<div class="blatt kassenbuch">
      <p data-t="f.money"></p>
      <div class="summen">
        <div class="summe kopf"><span></span><span>Einnahmen</span><span>Ausgaben</span><span>Ergebnis</span></div>
        ${summary('Heute', range(1))}${summary('Gestern', [book(today - 1)].filter((d) => d.day >= 0))}
        ${summary('7 Tage', range(7))}${summary(`${FINANCE_DAYS} Tage`, range(FINANCE_DAYS))}
      </div>
      <h3>Die letzten 14 Tage</h3>
      <div class="tagesbalken">${bars}</div>
      <p class="hinweis">Grün oben: Einnahmen · Rot unten: Ausgaben.</p>
      <h3>Posten</h3>
      <div class="preisstufe"><span>Zeitraum</span>${periods}</div>
      <ul class="liste">${rows}</ul>
      <h3>Buchungen</h3>
      <ul class="liste buchungen">${journal}</ul></div>`);
  }

  private marketplace(game: Game): string {
    const eco = game.state.economy;
    const month = game.month;
    const happening = economy.notes(eco, game.day, month).map((note) => `<li>${icon(note.days === null ? 'sonne' : 'glocke')}
        <div class="text"><b>${note.text}</b>${note.days === null ? `<small>Jahreszeit · ${month}</small>` : `<small>noch ${note.days === 1 ? 'bis morgen' : `${note.days} Tage`}</small>`}</div></li>`).join('');
    const rows = GOODS.map((good) => {
      const open = this.good === good.id;
      const line = [...eco.history[good.id], this.mid(game, good.id)];
      return `<li class="ware${open ? ' offen' : ''}" data-do="ware" data-arg="${good.id}" title="Klicken für Angebot, Nachfrage und Verlauf">${icon(good.id)}
        <div class="text"><b>${good.name}</b><small data-t="m.trend.${good.id}" data-class="m.tone.${good.id}"></small></div>
        ${chart(line, good.price, 64, 22)}
        <span class="wert" data-t="m.stock.${good.id}"></span>
        <span class="wert" data-t="m.sell.${good.id}"></span>
        <span class="wert" data-t="m.buy.${good.id}"></span></li>${open ? this.goodDetail(game, good.id, line) : ''}`;
    }).join('');
    return this.frame('Markt', 'Preise in Groschen je Stück', `<div class="blatt">
      <p data-t="m.open"></p>
      ${happening ? `<h3>Marktgeschehen</h3><ul class="liste geschehen">${happening}</ul>` : ''}
      <ul class="liste markt">
        <li class="kopfzeile"><div class="text">Ware</div><span class="verlauf">${economy.HISTORY_DAYS} Tage</span><span class="wert">Vorrat</span><span class="wert">Erlös</span><span class="wert">Kauf</span></li>
        ${rows}</ul>
      <p class="hinweis">Lieferanten bringen Ware, die Bürger kaufen sie; der Preis folgt dem Vorrat. Jedes Stück, das dein Knecht verkauft, drückt den Erlös für das nächste – und wird es billig, liefern die anderen weniger. Jahreszeit und Stadtgeschehen verschieben Angebot und Nachfrage.</p>
      <p class="hinweis">Gehandelt wird über den Karren deiner Werkstatt.</p></div>`);
  }

  private goodDetail(game: Game, id: GoodId, line: number[]): string {
    const eco = game.state.economy;
    const supply = economy.supplyOf(eco, id, game.month);
    const reasons = economy.reasons(eco, id, game.month);
    const low = Math.min(...line);
    const high = Math.max(...line);
    const from = supply.from.length > 0
      ? supply.from.map(({ supplier }) => `<li>${supplier.name[0].toUpperCase()}${supplier.name.slice(1)}: <span data-t="m.d.from.${supplier.id}"></span> am Tag</li>`).join('')
      : '<li>Niemand sonst in der Stadt fertigt diese Ware.</li>';
    return `<li class="detail"><div class="text">
        <div class="grosser-verlauf">${chart(line, GOOD[id].price, 380, 70)}
          <small>höchster Kurs ${number(Math.round(high))} Gr. · tiefster ${number(Math.round(low))} Gr. · gestrichelt: Grundpreis ${GOOD[id].price} Gr.</small></div>
        <div class="spalten">
          <div><b>Angebot</b><span data-t="m.d.supply"></span><ul>${from}</ul></div>
          <div><b>Nachfrage</b><span data-t="m.d.demand"></span><ul><li>Es kaufen ${GOOD[id].buyers}.</li></ul></div>
        </div>
        <small data-t="m.d.yesterday"></small>
        <small data-t="m.d.balance"></small>
        ${reasons.map((r) => `<small class="grund">${r}</small>`).join('')}
      </div></li>`;
  }
}
