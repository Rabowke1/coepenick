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
  /** Schattenkarte, Kantenglättung, Pixeldichte; wirkt nach dem Neuladen */
  grafik: 'hoch' | 'niedrig';
  /** Übersicht und Chronik eingeklappt (merkt sich der Knopf am Rand) */
  uebersichtZu: boolean;
  chronikZu: boolean;
}

export type SettingKey = keyof Settings;

export const DEFAULTS: Readonly<Settings> = {
  nachtsprung: true,
  start: 'lauf',
  turmuhr: 'spiel',
  kameraflug: true,
  kameratempo: 'normal',
  grafik: 'hoch',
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
  grafik: ['hoch', 'niedrig'],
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
