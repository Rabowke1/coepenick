// Einstellungen des Spielers. Sie liegen getrennt vom Spielstand im Browser
// (localStorage) und überstehen damit Neuladen, Neustart des Browsers und
// „Neues Spiel“. Gelesen wird streng: Unbekannte oder kaputte Werte fallen auf
// den Grundwert zurück, damit ein verdorbener Eintrag nie das Spiel aufhält.

export const SETTINGS_KEY = 'coepenick.einstellungen';
/** frühere Einzelschlüssel, beim ersten Laden übernommen */
const LEGACY = { nachtsprung: 'coepenick.nachtsprung', turmuhr: 'coepenick.turmuhr' };

export interface Settings {
  /** ab 23 Uhr von selbst zum nächsten Morgen springen */
  nachtsprung: boolean;
  /** Zeit beim Laden: angehalten oder gemächlich laufend */
  start: 'pause' | 'lauf';
  /** Turmuhr am Rathaus: Spielzeit oder Uhrzeit des Rechners */
  turmuhr: 'spiel' | 'echt';
  /** Kamera fliegt beim Öffnen eines Gebäudes hin */
  kameraflug: boolean;
  /** Tempo, mit dem WASD und Pfeiltasten die Karte schieben */
  kameratempo: 'langsam' | 'normal' | 'schnell';
  /** Grafikstufe; „eigen“, sobald eine Einzelheit von der Stufe abweicht */
  grafik: Preset | 'eigen';
  /** Kantenglättung: Nachbearbeitung (FXAA, SMAA), Mehrfachabtastung (MSAA) oder beides */
  kantenglaettung: 'aus' | 'fxaa' | 'smaa' | 'msaa4' | 'msaa8' | 'msaa8smaa';
  /** Renderauflösung in Prozent der Bildschirmauflösung; über 100 ist Supersampling */
  aufloesung: 50 | 75 | 100 | 150;
  /** Größe und Weichheit der Schattenkarte */
  schatten: 'niedrig' | 'mittel' | 'hoch' | 'ultra';
  /** Umgebungsverdeckung (GTAO): Kontaktschatten in Ecken, Fugen und unter Dächern */
  verdeckung: 'aus' | 'normal' | 'fein';
  /** Lichtschein um helle Stellen (Bloom) */
  lichtschein: boolean;
  /** Farbgebung und Randabdunklung wie bei einer Filmkamera */
  filmisch: boolean;
  /** Wasserspiegelung in halber oder voller Auflösung */
  wasser: 'einfach' | 'fein';
  /** Texturen auf Häusern und Requisiten: Kantenlänge der Kacheln in Bildpunkten */
  texturen: 'aus' | 512 | 1024 | 2048;
  /** Übersicht und Chronik eingeklappt (merkt sich der Knopf am Rand) */
  uebersichtZu: boolean;
  chronikZu: boolean;
}

export type SettingKey = keyof Settings;
export type Preset = 'niedrig' | 'mittel' | 'hoch' | 'ultra';

/** Einzelheiten der Grafik, die eine Stufe festlegt */
export const GRAPHICS_KEYS = [
  'kantenglaettung', 'aufloesung', 'schatten', 'verdeckung', 'lichtschein', 'filmisch', 'wasser', 'texturen',
] as const;
export type GraphicsKey = (typeof GRAPHICS_KEYS)[number];
export type Graphics = Pick<Settings, GraphicsKey>;

export const PRESETS: Record<Preset, Graphics> = {
  niedrig: { kantenglaettung: 'fxaa', aufloesung: 75, schatten: 'niedrig', verdeckung: 'aus', lichtschein: true, filmisch: false, wasser: 'einfach', texturen: 512 },
  mittel: { kantenglaettung: 'smaa', aufloesung: 100, schatten: 'mittel', verdeckung: 'aus', lichtschein: true, filmisch: true, wasser: 'einfach', texturen: 1024 },
  hoch: { kantenglaettung: 'msaa4', aufloesung: 100, schatten: 'hoch', verdeckung: 'normal', lichtschein: true, filmisch: true, wasser: 'einfach', texturen: 1024 },
  ultra: { kantenglaettung: 'msaa8smaa', aufloesung: 150, schatten: 'ultra', verdeckung: 'fein', lichtschein: true, filmisch: true, wasser: 'fein', texturen: 2048 },
};
const PRESET_NAMES = Object.keys(PRESETS) as Preset[];

export const DEFAULTS: Readonly<Settings> = {
  nachtsprung: true,
  start: 'lauf',
  turmuhr: 'spiel',
  kameraflug: true,
  kameratempo: 'normal',
  grafik: 'hoch',
  ...PRESETS.hoch,
  uebersichtZu: false,
  chronikZu: false,
};

/** erlaubte Werte je Einstellung, in der Reihenfolge der Knöpfe */
export const CHOICES: { [K in SettingKey]: readonly Settings[K][] } = {
  nachtsprung: [true, false],
  start: ['lauf', 'pause'],
  turmuhr: ['spiel', 'echt'],
  kameraflug: [true, false],
  kameratempo: ['langsam', 'normal', 'schnell'],
  grafik: ['niedrig', 'mittel', 'hoch', 'ultra', 'eigen'],
  kantenglaettung: ['aus', 'fxaa', 'smaa', 'msaa4', 'msaa8', 'msaa8smaa'],
  aufloesung: [50, 75, 100, 150],
  schatten: ['niedrig', 'mittel', 'hoch', 'ultra'],
  verdeckung: ['aus', 'normal', 'fein'],
  lichtschein: [true, false],
  filmisch: [true, false],
  wasser: ['einfach', 'fein'],
  texturen: ['aus', 512, 1024, 2048],
  uebersichtZu: [false, true],
  chronikZu: [false, true],
};

/** Faktor auf das Tempo beim Schieben der Karte */
export const PAN_FACTOR: Record<Settings['kameratempo'], number> = { langsam: 0.55, normal: 1, schnell: 1.7 };

/** das Nötigste von localStorage, damit sich das ohne Browser prüfen lässt */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isValid<K extends SettingKey>(key: K, value: unknown): value is Settings[K] {
  return (CHOICES[key] as readonly unknown[]).includes(value);
}

/** Liest die Einstellungen; ohne Speicher oder bei Fehlern gelten die Grundwerte. */
export function loadSettings(store: Store | null): Settings {
  const settings: Settings = { ...DEFAULTS };
  if (!store) return settings;
  let raw: unknown = null;
  try {
    const text = store.getItem(SETTINGS_KEY);
    raw = text === null ? null : JSON.parse(text);
  } catch {
    raw = null;
  }
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    for (const key of Object.keys(DEFAULTS) as SettingKey[]) {
      if (isValid(key, record[key])) (settings as unknown as Record<string, unknown>)[key] = record[key];
    }
    // Eine Stufe legt alle Einzelheiten fest (auch für Stände, die nur die Stufe kennen)
    if (settings.grafik !== 'eigen') Object.assign(settings, PRESETS[settings.grafik]);
    return settings;
  }
  // noch keine gemeinsamen Einstellungen: die alten Einzelschlüssel übernehmen
  try {
    if (store.getItem(LEGACY.nachtsprung) === 'aus') settings.nachtsprung = false;
    if (store.getItem(LEGACY.turmuhr) === 'echt') settings.turmuhr = 'echt';
  } catch {
    // gesperrter Speicher: Grundwerte
  }
  return settings;
}

/** Stufe, deren Einzelheiten genau zu den Einstellungen passen, sonst null */
export function matchingPreset(settings: Graphics): Preset | null {
  return PRESET_NAMES.find((name) => GRAPHICS_KEYS.every((key) => PRESETS[name][key] === settings[key])) ?? null;
}

/**
 * Ändert eine Einstellung samt Folgen: Eine Stufe setzt alle Einzelheiten,
 * eine Einzelheit macht die Grafik zu „eigen“ – es sei denn, sie trifft wieder
 * genau eine Stufe. Liefert false für unbekannte Werte.
 */
export function change<K extends SettingKey>(settings: Settings, key: K, value: Settings[K]): boolean {
  if (!isValid(key, value)) return false;
  settings[key] = value;
  if (key === 'grafik' && value !== 'eigen') Object.assign(settings, PRESETS[value as Preset]);
  if ((GRAPHICS_KEYS as readonly string[]).includes(key)) settings.grafik = matchingPreset(settings) ?? 'eigen';
  return true;
}

/** ob eine Einstellung die Darstellung betrifft */
export function isGraphics(key: SettingKey): boolean {
  return key === 'grafik' || (GRAPHICS_KEYS as readonly string[]).includes(key);
}

/** Schreibt die Einstellungen; liefert false, wenn der Browser es nicht erlaubt. */
export function saveSettings(store: Store | null, settings: Settings): boolean {
  if (!store) return false;
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(settings));
    store.removeItem(LEGACY.nachtsprung);
    store.removeItem(LEGACY.turmuhr);
    return true;
  } catch {
    return false;
  }
}
