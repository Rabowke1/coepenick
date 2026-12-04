import { describe, expect, it } from 'vitest';
import { DEFAULTS, loadSettings, saveSettings, SETTINGS_KEY, type Store } from './settings.ts';

function memory(entries: Record<string, string> = {}): Store & { data: Map<string, string> } {
  const data = new Map(Object.entries(entries));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

describe('Einstellungen', () => {
  it('beginnt ohne Speicher mit den Grundwerten', () => {
    expect(loadSettings(null)).toEqual(DEFAULTS);
    expect(loadSettings(memory())).toEqual(DEFAULTS);
  });

  it('übersteht Speichern und Neuladen', () => {
    const store = memory();
    const settings = { ...DEFAULTS, nachtsprung: false, turmuhr: 'echt' as const, kameratempo: 'schnell' as const, grafik: 'niedrig' as const, chronikZu: true };
    expect(saveSettings(store, settings)).toBe(true);
    expect(loadSettings(store)).toEqual(settings);
  });

  it('übernimmt die alten Einzelschlüssel und räumt sie beim Speichern weg', () => {
    const store = memory({ 'coepenick.nachtsprung': 'aus', 'coepenick.turmuhr': 'echt' });
    const settings = loadSettings(store);
    expect(settings.nachtsprung).toBe(false);
    expect(settings.turmuhr).toBe('echt');
    saveSettings(store, settings);
    expect([...store.data.keys()]).toEqual([SETTINGS_KEY]);
  });

  it('verwirft kaputte und unbekannte Werte einzeln', () => {
    const store = memory({ [SETTINGS_KEY]: JSON.stringify({ nachtsprung: 'ja', start: 'pause', grafik: 'ultra', fremd: 1 }) });
    expect(loadSettings(store)).toEqual({ ...DEFAULTS, start: 'pause' });
    expect(loadSettings(memory({ [SETTINGS_KEY]: '{kaputt' }))).toEqual(DEFAULTS);
    expect(loadSettings(memory({ [SETTINGS_KEY]: '[1,2]' }))).toEqual(DEFAULTS);
  });

  it('läuft weiter, wenn der Browser den Speicher sperrt', () => {
    const locked: Store = {
      getItem: () => { throw new Error('gesperrt'); },
      setItem: () => { throw new Error('gesperrt'); },
      removeItem: () => { throw new Error('gesperrt'); },
    };
    expect(loadSettings(locked)).toEqual(DEFAULTS);
    expect(saveSettings(locked, DEFAULTS)).toBe(false);
  });
});
