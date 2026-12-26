'use strict';
/* Entscheidungsbriefing: leitet aus den Tageswerten und Streckenideen ab, was je Zeitpunkt zu entscheiden ist. Ohne Anzeige, läuft in Browser und Node. */
const Briefing = (() => {
  const C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const PH = [['p3', '5 bis 3 Tage vorher'], ['p2', '2 Tage vorher'], ['p1', 'Vorabend'], ['p0', 'Flugmorgen'], ['px', 'Nach dem Flug']];
  const phase = lead => lead >= 3 ? 'p3' : lead === 2 ? 'p2' : lead === 1 ? 'p1' : 'p0';
  // Spanne in 50er-Schritten; liegen beide Enden zusammen, wird keine Breite erfunden
  const r50 = x => Math.round(x / 50) * 50;
  function span(lo, hi) { const a = r50(lo), b = r50(hi); return {a, b, eins: a === b}; }
  // Thermikfenster mit einer Stunde Reserve am Ende
  function fenster(c) { return c.ok ? {von: c.from, bis: c.to - 1, ende: c.to, eng: c.to - 1 - c.from < 2} : null; }
  const rang = L => [...L].sort((p, q) => q.c.ok - p.c.ok || q.c.km - p.c.km);
  // Feuchte und trockene Variante: nur eine Stimme je Modellfamilie
  function varianten(x) {
    const f = x.c.fams.map(m => ({m, s: x.st[m]})).sort((p, q) => p.s.rain - q.s.rain); if (f.length < 2) return null;
    const t = f[0], n = f.at(-1); return {trocken: t, feucht: n, gleich: n.s.rain - t.s.rain < 1};
  }
  const RI = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
  const richtung = g => RI[Math.round((g % 360 + 360) % 360 / 45) % 8];
  // Welche Seite des Platzes ist besser? Summe der Reisegeschwindigkeit bei 50, 100 und 150 km, 12 bis 16 Uhr
  function region(Fs, d, home, set) {
    const P = C.perf(set), je = Fs.map(F => {
      const v = RI.map((_, i) => { let s = 0, n = 0; for (const km of [50, 100, 150]) for (let t = 12; t <= 16; t++) { const w = C.at(F, d, t, ...C.move(home, i * 45, km)); if (!w) continue; n++; if (C.usable(w[0], w[1], w[4], set)) s += P.v(w[0]); } return n > 7 ? s / n : null; });
      const g = v.filter(x => x != null), m = g.reduce((p, q) => p + q, 0) / (g.length || 1), b = Math.max(...g, 0); return {i: v.indexOf(b), plus: m > 0 ? b / m - 1 : 0};
    });
    if (!je.length || je.some(q => q.plus <= 0)) return null;
    const ab = Math.abs((je[0].i - je.at(-1).i + 12) % 8 - 4), klar = je.every(q => q.plus >= .1) && ab <= 1;
    return {klar, name: RI[je[0].i], modelle: je.length, uneins: ab > 1 && je.every(q => q.plus >= .1)};
  }
  function wind(F, d, t, p) { const w = F && C.at(F, d, t, p[0], p[1]); if (!w) return null; const u = w[2], v = w[3]; return {kmh: Math.hypot(u, v), aus: richtung(Math.atan2(-u, -v) * 180 / Math.PI)}; }
  // Mittlerer Wind längs des Kurses je Schenkel, positiv ist Rückenwind
  function schenkel(F, d, pts, log) {
    const o = []; let a = 0;
    for (let l = 1; l < pts.length; l++) {
      const p = pts[l - 1], q = pts[l], D = C.dist(p, q), dy = q[0] - p[0], dx = (q[1] - p[1]) * Math.cos((p[0] + q[0]) / 2 * Math.PI / 180), len = Math.hypot(dx, dy) || 1; let s = 0, n = 0;
      for (const e of log) if (e[0] > a + .1 && e[0] <= a + D + .1) { const w = C.at(F, d, Math.min(e[1], F.h0 + F.nh - 1), e[6], e[7]); if (w) { s += (w[2] * dx + w[3] * dy) / len; n++; } }
      a += D; if (n) o.push({nach: richtung(Math.atan2(dx, dy) * 180 / Math.PI), km: D, laengs: s / n});
    }
    return o;
  }
  /* Sicherheit einer Idee: Der schwächste Punkt entscheidet, die Gründe stehen dabei. Die Schwellen sind gesetzt, nicht an Flügen geprüft. */
  const STUFE = ['gering', 'mittel', 'hoch'];
  function sicherheit(o, c, T) {
    let s = 2; const g = [], auf = (k, t) => { s = Math.min(s, k); g.push(t); };
    if (o.alt == null) auf(1, 'nur ein Modell gerechnet');
    else if (!o.alt) auf(0, 'nur in einem der beiden Modelle fliegbar');
    else { const q = Math.min(o.km, o.alt) / Math.max(o.km, o.alt); if (q < .6) auf(0, 'beide Modelle liegen weit auseinander'); else if (q < .8) auf(1, 'beide Modelle weichen voneinander ab'); }
    if (c.n < 2) auf(0, 'Tag nur mit einer Modellfamilie bewertet'); else if (c.conf === 'gering') auf(0, 'Modelle sind sich über den Tag uneinig'); else if (c.conf === 'mittel') auf(1, 'Einigkeit über den Tag nur mittel');
    if (!c.ok) auf(0, 'am Startplatz sieht die Mehrheit der Modelle keine Thermik');
    else if (o.r.t > c.to) auf(0, 'Ankunft erst nach dem Thermikende am Startplatz'); else if (o.r.t > c.to - 1) auf(1, 'Ankunft in der letzten Thermikstunde');
    const h = arbeitshoehe(o.r.log, T); if (h) { if (h.knapp > .1) auf(0, `auf ${Math.round(h.knapp * 20) * 5} % der Strecke weniger als 600 m über Grund`); else if (h.min < 500) auf(1, `Höhe über Grund kurz nur um ${Math.round(h.min / 50) * 50} m`); else if (h.tief > .25) auf(1, `auf ${Math.round(h.tief * 20) * 5} % der Strecke weniger als 1.000 m über Grund`); }
    if (o.r.gap < 300) auf(0, 'an der engsten Stelle weniger als 300 m Reserve'); else if (o.r.gap < 600) auf(1, 'an der engsten Stelle weniger als 600 m Reserve');
    return {stufe: STUFE[s], gruende: g};
  }
  function arbeitshoehe(log, T) { // gerechnete Flughöhe über dem mittleren Gelände der 3-km-Zelle
    if (!T || !log?.length) return null; let min = 1e5, tief = 0, knapp = 0, last = 0;
    for (const e of log) { const c = C.cell(T, e[6], e[7]); if (c >= 0) { const h = e[9] - T.mid[c] * 20; min = Math.min(min, h); if (h < 1000) tief += e[0] - last; if (h < 600) knapp += e[0] - last; } last = e[0]; }
    return min < 1e5 ? {min, tief: tief / last, knapp: knapp / last} : null;
  }
  // Abflugzeiten, die in allen gerechneten Modellen durchkommen und vor der Reservestunde ankommen
  function abflug(sw, bis) { const ok = sw.filter(x => x.r.every(r => r.ok && r.t <= bis)); if (!ok.length) return null; const n = ok.at(-1).t0 - ok[0].t0; return {von: ok[0].t0, bis: ok.at(-1).t0, luecke: ok.length - 1 < n / .5}; }
  // Hinweise, die nicht in die Rechnung eingehen
  function hinweise(c, elev, vortag, w) {
    const o = [], f = x => Math.round(x), tief = c.top - elev;
    if (c.ws >= 25) {
      const r = c.ok && tief >= 1000 ? `Reihungen möglich${w ? `, dann etwa längs zum Wind aus ${w.aus}` : ''}. Ob Cumulus entsteht, steht noch nicht in den Daten.` : '';
      if (c.ws > 35) o.push({warn: true, t: `Starker Höhenwind (${f(c.ws)} km/h): Thermik kann zerrissen sein, Gegenwindschenkel kosten viel. ${r}`}); else if (r) o.push({t: `Höhenwind ${f(c.ws)} km/h: ${r}`});
    }
    if (vortag == null) o.push({t: 'Nasser Boden: nicht beurteilbar, der Vortag fehlt in den Daten.'});
    else if (vortag >= 2) o.push({warn: true, t: `Boden vermutlich nass: Am Vortag ${vortag.toFixed(1).replace('.', ',')} mm Regen zwischen 9 und 19 Uhr (Median der Modelle). Thermik kann später und schwächer kommen als gerechnet.`});
    else o.push({t: `Boden: am Vortag ${vortag < .1 ? 'kein nennenswerter Regen' : vortag.toFixed(1).replace('.', ',') + ' mm Regen'} zwischen 9 und 19 Uhr. Gemessene oder gerechnete Bodenfeuchte fehlt noch.`});
    return o;
  }
  return {PH, phase, span, fenster, rang, varianten, region, wind, schenkel, sicherheit, arbeitshoehe, abflug, hinweise, richtung};
})();
if (typeof module !== 'undefined') module.exports = Briefing;
