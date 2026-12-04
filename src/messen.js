// Messmodus (?messen): feste Kamerafahrt durch Gesamtansicht, Markt, Lange Gasse,
// Fluss und Neubauviertel. Schreibt Bildzeiten, Zeichenaufrufe, Dreiecke und
// Speicher in die Konsole – Grundlage für jeden Vergleich vorher/nachher
// (docs/GRAFIKPLAN.md, Abschnitt 8). Das Ergebnis liegt danach auch unter
// window.coepenick.messung.
import * as THREE from 'three';

const WARMUP = 2; // Sekunden Vorlauf (Shader, Schattenkarte), nicht gemessen
const HOLD = 1.5; // Sekunden Stand an jeder Station
const FLIGHT = 4.5; // Sekunden Flug zur nächsten Station

const round = (value, digits = 2) => (value === null ? null : Number(value.toFixed(digits)));
const mean = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);
function quantile(sorted, share) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
}

function summarize(name, samples) {
  const times = [...samples.interval].sort((a, b) => a - b);
  const average = mean(times);
  return {
    abschnitt: name,
    bilder: times.length,
    bildMs: round(average),
    medianMs: round(quantile(times, 0.5)),
    p95Ms: round(quantile(times, 0.95)),
    p99Ms: round(quantile(times, 0.99)),
    maxMs: round(times.at(-1) ?? null),
    bilderJeSekunde: average ? round(1000 / average, 1) : null,
    cpuMs: round(mean(samples.cpu)),
    gpuMs: round(mean(samples.gpu)),
    aufrufe: round(mean(samples.calls), 0),
    aufrufeMax: samples.calls.length ? Math.max(...samples.calls) : null,
    dreiecke: round(mean(samples.triangles), 0),
    dreieckeMax: samples.triangles.length ? Math.max(...samples.triangles) : null,
  };
}

const emptySamples = () => ({ interval: [], cpu: [], gpu: [], calls: [], triangles: [] });

export class Messfahrt {
  /**
   * @param renderer, camera, controls Darstellung und Kamera aus main.js
   * @param stations Liste [{ name, eye: [x, y, z], target: [x, y, z] }]; die Fahrt schließt sich zur ersten
   * @param context Angaben, die im Ergebnis stehen sollen (Grafikstufe, Bildgröße …)
   */
  constructor(renderer, camera, controls, stations, context) {
    this.renderer = renderer;
    this.camera = camera;
    this.controls = controls;
    this.stations = stations.map((s) => ({
      name: s.name, eye: new THREE.Vector3(...s.eye), target: new THREE.Vector3(...s.target),
    }));
    this.context = context;
    this.samples = this.stations.map(emptySamples);
    this.elapsed = -WARMUP;
    this.lastNow = null;
    this.frame = null; // laufendes Bild: { start, section }
    this.done = false;
    this.result = null;

    // Über alle Durchgänge eines Bildes zählen (Schatten, Spiegelung, Szene, Nachbearbeitung)
    this.autoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;

    // GPU-Zeit je Bild, wenn der Browser die Zeitabfrage hergibt
    this.gl = renderer.getContext();
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.query = null;
    this.queries = [];

    this.badge = document.createElement('div');
    this.badge.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:50;'
      + 'padding:8px 14px;border-radius:6px;background:rgba(20,16,12,.82);color:#f3e7cf;'
      + 'font:14px/1.4 system-ui,sans-serif;white-space:pre;pointer-events:none';
    document.body.append(this.badge);
    document.body.dataset.messen = 'läuft';
  }

  get duration() {
    return this.stations.length * (HOLD + FLIGHT);
  }

  /** Am Anfang jedes Bildes: Zähler zurücksetzen, Kamera auf die Fahrt setzen, Zeitnahme starten. */
  begin() {
    const now = performance.now();
    if (this.frame) this.samples[this.frame.section].interval.push(now - this.frame.start);
    this.frame = null;
    this.renderer.info.reset();
    this.collectQueries();

    if (this.lastNow !== null) this.elapsed += (now - this.lastNow) / 1000;
    this.lastNow = now;
    if (this.elapsed >= this.duration) {
      this.finish();
      return;
    }

    const time = Math.max(0, this.elapsed);
    const section = Math.min(this.stations.length - 1, Math.floor(time / (HOLD + FLIGHT)));
    const from = this.stations[section];
    const to = this.stations[(section + 1) % this.stations.length];
    const share = THREE.MathUtils.clamp((time - section * (HOLD + FLIGHT) - HOLD) / FLIGHT, 0, 1);
    const k = share * share * (3 - 2 * share);
    this.camera.position.lerpVectors(from.eye, to.eye, k);
    this.controls.target.lerpVectors(from.target, to.target, k);
    this.badge.textContent = this.elapsed < 0
      ? 'Messfahrt beginnt …'
      : `Messfahrt: ${from.name} · ${Math.floor(time)} von ${this.duration} s`;

    if (this.elapsed < 0) return;
    this.frame = { start: now, section };
    if (this.timer && !this.query) {
      this.query = this.gl.createQuery();
      this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query);
    }
  }

  /** Nach dem Zeichnen: Rechenzeit, Zeichenaufrufe und Dreiecke dieses Bildes festhalten. */
  end() {
    if (!this.frame) return;
    const samples = this.samples[this.frame.section];
    samples.cpu.push(performance.now() - this.frame.start);
    samples.calls.push(this.renderer.info.render.calls);
    samples.triangles.push(this.renderer.info.render.triangles);
    if (this.query) {
      this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
      this.queries.push({ query: this.query, section: this.frame.section });
      this.query = null;
    }
  }

  collectQueries(wait = false) {
    const { gl } = this;
    while (this.queries.length) {
      const { query, section } = this.queries[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        if (!wait) return;
        this.queries.shift(); // am Ende der Fahrt nicht mehr warten
        gl.deleteQuery(query);
        continue;
      }
      if (!gl.getParameter(this.timer.GPU_DISJOINT_EXT)) {
        this.samples[section].gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      }
      gl.deleteQuery(query);
      this.queries.shift();
    }
  }

  finish() {
    this.done = true;
    this.collectQueries(true);
    this.renderer.info.autoReset = this.autoReset;

    const all = emptySamples();
    for (const samples of this.samples) for (const key in all) all[key].push(...samples[key]);
    const debug = this.gl.getExtension('WEBGL_debug_renderer_info');
    const memory = this.renderer.info.memory;
    this.result = {
      zeitpunkt: new Date().toISOString(),
      ...this.context,
      karte: debug ? this.gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : this.gl.getParameter(this.gl.RENDERER),
      dauerSekunden: this.duration,
      gpuZeitGemessen: all.gpu.length > 0,
      gesamt: summarize('gesamt', all),
      abschnitte: this.stations.map((s, i) => summarize(s.name, this.samples[i])),
      speicher: {
        geometrien: memory.geometries,
        texturen: memory.textures,
        programme: this.renderer.info.programs?.length ?? null,
        // nur Chrome/Edge; sonst null
        jsHeapMB: performance.memory ? round(performance.memory.usedJSHeapSize / 2 ** 20, 1) : null,
      },
    };

    const total = this.result.gesamt;
    console.table([...this.result.abschnitte, total]);
    console.log('Speicher', this.result.speicher);
    console.log(`MESSEN ${JSON.stringify(this.result)}`);
    this.badge.style.pointerEvents = 'auto';
    this.badge.textContent = `Messfahrt fertig · ${this.result.grafik} · ${this.result.bild.breite}×${this.result.bild.hoehe}\n`
      + `Bild ${total.bildMs} ms (p95 ${total.p95Ms}, p99 ${total.p99Ms}) · ${total.bilderJeSekunde} Bilder/s\n`
      + `CPU ${total.cpuMs} ms · GPU ${total.gpuMs ?? '–'} ms · ${total.aufrufe} Aufrufe · ${total.dreiecke} Dreiecke\n`
      + 'Einzelwerte in der Konsole (F12)';
    document.body.dataset.messen = 'fertig';
  }
}
