// Ausbau der Tischlerei: drei Stufen des Hauses und die Ausstattung, die neue
// Waren freischaltet oder eine Arbeit beschleunigt. Reine Daten; was davon
// eingebaut ist, steht im Spielzustand (GameState.workshop).
//
// Orte in Modellkoordinaten der Werkstatt (x nach rechts, z zur Straße, wie in
// nav.ts). Die Blender-Skripte unter assets/ bauen Halle und Haus an dieselben
// Stellen; die Ausstattung stellt die Darstellung an `spot` auf.
import type { Amounts } from './goods.ts';

export type FittingId =
  | 'spannsaege' | 'schnitzbank' | 'holzschuppen'
  | 'leimkueche' | 'drechselbank' | 'trockenboden'
  | 'saegegrube' | 'intarsientisch' | 'bildschnitzerei';

export interface Cost { money: number; goods: Amounts }

export interface StageDef {
  level: 1 | 2 | 3;
  name: string;
  /** was sich am Haus ändert */
  look: string;
  workplaces: number;
  storage: number;
  /** Plätze für Ausstattung insgesamt */
  slots: number;
  cost: Cost;
  /** Bauzeit in Arbeitsstunden (gebaut wird nur bei Tag) */
  hours: number;
  /** Wegknoten, an denen die Zimmerleute arbeiten */
  builders: string[];
}

export interface FittingDef {
  id: FittingId;
  name: string;
  /** ab dieser Ausbaustufe einzubauen */
  stage: 1 | 2 | 3;
  effect: string;
  look: string;
  cost: Cost;
  hours: number;
  /** zusätzlicher Lagerplatz */
  storage?: number;
  /** Faktor auf die Arbeitszeit eines Rezepts */
  faster?: { recipe: string; factor: number };
  /** Aufstellort: x, z, Drehung um die Hochachse (Vorderseite des Modells zeigt zum Wegknoten) */
  spot: [number, number, number];
  /** Wegknoten davor, an dem der Zimmermann arbeitet */
  node: string;
}

export const STAGES: StageDef[] = [
  {
    level: 1, name: 'Werkstatt', look: 'Fachwerkhaus mit offenem Schauer, Hobelbank und Sägebock',
    workplaces: 2, storage: 160, slots: 2, cost: { money: 0, goods: {} }, hours: 0, builders: [],
  },
  {
    level: 2, name: 'Tischlerei', look: 'Werkhalle mit eigenem Giebel und offenem Tor, gepflasterter Hof, schmiedeeisernes Zunftschild',
    workplaces: 4, storage: 260, slots: 5, cost: { money: 450, goods: { bretter: 20, eichenholz: 6 } }, hours: 22,
    builders: ['hallenTor', 'linksHof'],
  },
  {
    level: 3, name: 'Meisterschreinerei', look: 'gemauertes Erdgeschoss, vorkragendes Obergeschoss mit Erker, Laternen und Auslage vor der Tür',
    workplaces: 6, storage: 400, slots: 8, cost: { money: 1200, goods: { bretter: 30, eichenholz: 15, eisenbeschlag: 6 } }, hours: 44,
    builders: ['eckeLinks', 'vorTisch'],
  },
];

export const FITTINGS: FittingDef[] = [
  {
    id: 'spannsaege', name: 'Spannsägengestell', stage: 1, effect: 'Bretter sägen geht ein Viertel schneller',
    look: 'großer Sägerahmen im Hof', cost: { money: 60, goods: { bretter: 4 } }, hours: 6,
    faster: { recipe: 'bretter', factor: 0.75 }, spot: [-12.1, 4.6, Math.PI / 2], node: 'f_spannsaege',
  },
  {
    id: 'schnitzbank', name: 'Schnitzbank', stage: 1, effect: 'schaltet Holzgeschirr frei',
    look: 'Bank mit Schnitzzeug und Schalen', cost: { money: 50, goods: { bretter: 3 } }, hours: 6,
    spot: [-8.0, 4.7, -Math.PI / 2], node: 'f_schnitzbank',
  },
  {
    id: 'holzschuppen', name: 'Holzschuppen', stage: 1, effect: '80 Traglasten mehr Lagerplatz',
    look: 'Schuppen mit Stammholz', cost: { money: 80, goods: { bretter: 12 } }, hours: 8,
    storage: 80, spot: [-12.2, 0.6, Math.PI / 2], node: 'f_holzschuppen',
  },
  {
    id: 'leimkueche', name: 'Leimküche', stage: 2, effect: 'schaltet die Truhe frei',
    look: 'Leimkessel über offenem Feuer', cost: { money: 120, goods: { bretter: 4, eisenbeschlag: 2 } }, hours: 10,
    spot: [-4.3, -8.6, 0], node: 'f_leimkueche',
  },
  {
    id: 'drechselbank', name: 'Drechselbank', stage: 2, effect: 'schaltet den Lehnstuhl frei',
    look: 'Tretdrechselbank in der Werkhalle', cost: { money: 140, goods: { bretter: 6, eisenbeschlag: 2 } }, hours: 10,
    spot: [-11.5, -7.6, 0], node: 'f_drechselbank',
  },
  {
    id: 'trockenboden', name: 'Trockengestell', stage: 2, effect: 'schaltet die Bettstatt frei (abgelagerte Eiche)',
    look: 'überdachtes Gestell mit Eichenbohlen', cost: { money: 160, goods: { bretter: 14 } }, hours: 12,
    spot: [-0.6, -8.6, 0], node: 'f_trockenboden',
  },
  {
    id: 'saegegrube', name: 'Sägegrube', stage: 3, effect: 'schaltet Eichenbohlen frei',
    look: 'Grube mit aufgebocktem Eichenstamm', cost: { money: 220, goods: { bretter: 8 } }, hours: 16,
    spot: [3.6, -8.3, 0], node: 'f_saegegrube',
  },
  {
    id: 'intarsientisch', name: 'Intarsientisch', stage: 3, effect: 'schaltet Schrank und Kunstkästchen frei',
    look: 'Tisch mit Furnierstapeln in der Werkhalle', cost: { money: 300, goods: { bretter: 6, eichenholz: 4 } }, hours: 16,
    spot: [-8.9, -7.6, 0], node: 'f_intarsientisch',
  },
  {
    id: 'bildschnitzerei', name: 'Bildschnitzerei', stage: 3, effect: 'schaltet das Chorgestühl frei',
    look: 'halbfertiges geschnitztes Gestühl im Hof', cost: { money: 380, goods: { eichenholz: 6 } }, hours: 20,
    spot: [-8.2, 0.6, -Math.PI / 2], node: 'f_bildschnitzerei',
  },
];

export const FITTING = Object.fromEntries(FITTINGS.map((f) => [f.id, f])) as Record<FittingId, FittingDef>;

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
