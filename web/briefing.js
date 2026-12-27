'use strict';
/* Entscheidungsbriefing: leitet aus den Tageswerten und Streckenideen ab, was je Zeitpunkt zu entscheiden ist. Ohne Anzeige, läuft in Browser und Node. */
const Briefing = (() => {
  const C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const PH = [['p3', '5 bis 3 Tage vorher'], ['p2', '2 Tage vorher'], ['p1', 'Vorabend'], ['p0', 'Am Flugtag früh'], ['px', 'Nach dem Flug']];
  const phase = lead => lead >= 3 ? 'p3' : lead === 2 ? 'p2' : lead === 1 ? 'p1' : 'p0';
  // Spanne in 50er-Schritten; liegen beide Enden zusammen, wird keine Breite erfunden
  const r50 = x => Math.round(x / 50) * 50;
  function span(lo, hi) { const a = r50(lo), b = r50(hi); return {a, b, eins: a === b}; }
  // Thermikfenster mit Reserve am Ende, res in Stunden
  function fenster(c, res = 1) { return c.ok ? {von: c.from, bis: c.to - res, ende: c.to, eng: c.to - res - c.from < 2} : null; }
  /* Güte eines Tages. offen: Modelle widersprechen sich oder nur eine Modellfamilie. gut ab 500 km, schwach unter 250 km, wie in der Prüfung der Trefferquote */
  function guete(c) { // fehlt: ohne Prognose des Anbieters kein Urteil. Mit ihr macht Uneinigkeit der Modelle das Urteil nur unsicherer
    if (c.fehlt) return 'fehlt';
    if (!c.anb) if (c.n < 2 || c.conf === 'gering' && c.min < 500 && c.max >= 400) return 'offen';
    if (!c.ok || c.km < 250 || c.to - c.from < 3) return 'schwach';
    return c.km >= 500 ? 'gut' : 'maessig';
  }
  const STELLE = {gut: 0, maessig: 1, offen: 2, fehlt: 2, schwach: 3}, rang = L => [...L].sort((p, q) => STELLE[guete(p.c)] - STELLE[guete(q.c)] || q.c.km - p.c.km);
  // Feuchte und trockene Variante: nur eine Stimme je Modellfamilie
  function varianten(x) {
    const f = x.c.fams.map(m => ({m, s: x.st[m]})).sort((p, q) => p.s.rain - q.s.rain); if (f.length < 2) return null;
    const t = f[0], n = f.at(-1); return {trocken: t, feucht: n, gleich: n.s.rain - t.s.rain < 1};
  }
  const RI = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
  const richtung = g => RI[Math.round((g % 360 + 360) % 360 / 45) % 8];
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
    if (c.wind === 'ohne') auf(0, 'ohne Wind gerechnet'); else if (c.wind === 'hand') auf(1, 'Wind von Hand eingetragen und überall gleich'); else if (o.alt == null) auf(1, 'nur ein Modell gerechnet');
    else if (!o.alt) auf(0, 'nur in einem der beiden Modelle fliegbar');
    else { const q = Math.min(o.km, o.alt) / Math.max(o.km, o.alt); if (q < .6) auf(0, c.anb ? 'der Wind aus beiden Modellen führt zu sehr verschiedenen Strecken' : 'beide Modelle liegen weit auseinander'); else if (q < .8) auf(1, c.anb ? 'der Wind aus beiden Modellen führt zu verschiedenen Strecken' : 'beide Modelle weichen voneinander ab'); }
    if (c.wind === 'alt') auf(0, 'Wind aus einem alten Wetterlauf');
    if (!c.n) auf(0, 'keine Modelldaten zum Vergleich'); else if (c.n < 2) auf(0, 'Tag nur mit einer Modellfamilie bewertet'); else if (c.conf === 'gering') auf(0, c.abw ? 'Wettermodelle stützen die Thermikprognose nicht' : 'Modelle sind sich über den Tag uneinig'); else if (c.conf === 'mittel') auf(1, 'Einigkeit über den Tag nur mittel');
    if (!c.ok) auf(0, c.anb ? 'am Startplatz ist keine nutzbare Thermik vorhergesagt' : 'am Startplatz sieht die Mehrheit der Modelle keine Thermik');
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
  /* Karte des Tages: Potenzial je Zelle und Modell (Reisegeschwindigkeit je nutzbarer Stunde, aufsummiert).
     Beste Bereiche: Zellen, die in jedem gerechneten Modell zum besten Fünftel gehören */
  function gebiet(Fs, d, set, K = 40) {
    const P = C.perf(set), F0 = Fs[0], n = F0.n, la0 = F0.lats[0], la1 = F0.lats[n - 1], lo0 = F0.lons[0], lo1 = F0.lons[n - 1];
    const ort = k => [la0 + (la1 - la0) * ((k / K | 0) + .5) / K, lo0 + (lo1 - lo0) * (k % K + .5) / K];
    const je = Fs.map(F => Array.from({length: K * K}, (_, k) => { const [la, lo] = ort(k); let s = 0, m = 0; const vm = C.mtnV(F.terrain, la, lo, F.days[d], set); for (let t = F.h0; t < F.h0 + F.nh; t++) { const w = C.at(F, d, t, la, lo); if (!w) continue; m++; if (C.usable(w[0], w[1], w[4], set)) s += vm || P.v(w[0]); } return m > 5 ? s : null; }));
    const wert = je[0].map((_, k) => { const v = je.map(x => x[k]); return v.includes(null) ? null : Math.min(...v); }), voll = wert.map((v, k) => v == null ? -1 : k).filter(k => k >= 0); if (!voll.length) return null;
    const q = (x, p) => { const s = voll.map(k => x[k]).sort((a, b) => a - b); return s[Math.min(s.length - 1, s.length * p | 0)]; }, gr = je.map(x => q(x, .8)), klar = je.every((x, i) => gr[i] > 100 && gr[i] >= 1.1 * q(x, .5));
    const best = new Uint8Array(K * K); if (klar) for (const k of voll) if (je.every((x, i) => x[k] >= gr[i])) best[k] = 1;
    // zusammenhängende Bereiche, Kleinstflächen unter 8 Zellen fallen weg
    const seen = new Uint8Array(K * K), zonen = [];
    for (const k0 of voll) { if (!best[k0] || seen[k0]) continue; const S = [k0], Z = []; seen[k0] = 1; while (S.length) { const k = S.pop(); Z.push(k); const i = k % K, j = k / K | 0; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const m = b * K + a; if (a >= 0 && b >= 0 && a < K && b < K && best[m] && !seen[m]) { seen[m] = 1; S.push(m); } } }
      if (Z.length < 8) for (const k of Z) best[k] = 0; else { const c = Z.map(ort), g = [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length], kern = c.reduce((a, b) => C.dist(b, g) < C.dist(a, g) ? b : a), v = Z.map(k => wert[k]); zonen.push({zellen: Z.length, kern, km: v.reduce((a, b) => a + b, 0) / v.length}); } }
    return {K, je, wert, best, klar, zonen: zonen.sort((a, b) => b.zellen - a.zellen), la0, la1, lo0, lo1};
  }
  /* Umlaufrichtung: dieselbe Aufgabe vorwärts und rückwärts, je Modell der schnellste Abflug mit Ankunft bis zur Reservestunde.
     Erst ab 3 km/h Unterschied in allen Modellen gilt eine Richtung als besser; die Schwelle ist gesetzt */
  const uhr = pts => { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += (pts[i + 1][1] - pts[i][1]) * (pts[i + 1][0] + pts[i][0] - 2 * pts[0][0]); return s > 0; };
  function umlauf(Fs, d, pts, set, bis, ende) { // ende: gerechnetes Thermikende, falls die Reservestunde in keiner Richtung reicht
    const u = vergleich(Fs, d, pts, set, bis); if (!u || u.art !== 'keine' || !ende) return u; const w = vergleich(Fs, d, pts, set, ende); w.knapp = w.art !== 'keine'; return w;
  }
  function vergleich(Fs, d, pts, set, bis) {
    if (pts.length < 4 || C.dist(pts[0], pts.at(-1)) > 5) return null;
    const lauf = p => { const sw = C.sweep(Fs, d, p, set), je = Fs.map((_, i) => { const ok = sw.filter(x => x.r[i].ok && x.r[i].t <= bis).sort((a, b) => b.r[i].v - a.r[i].v)[0]; return ok ? {t0: ok.t0, r: ok.r[i]} : null; }); return {pts: p, uhr: uhr(p), nach: kurs(p[0], p[1]), je}; };
    const a = lauf(pts), b = lauf([...pts].reverse()), da = a.je.every(Boolean), db = b.je.every(Boolean);
    if (!da && !db) return {art: 'keine', a, b};
    if (da !== db) return {art: 'nur', gut: da ? a : b, schlecht: da ? b : a, diff: null};
    const diff = a.je.map((x, i) => x.r.v - b.je[i].r.v), vor = Math.sign(diff[0]), gut = vor >= 0 ? a : b;
    return {art: diff.every(x => Math.abs(x) < 3) ? 'gleich' : diff.every(x => x * vor >= 3) ? 'klar' : 'uneins', gut, schlecht: gut === a ? b : a, diff: diff.map(x => x * (vor || 1))};
  }
  const kurs = (p, q) => richtung(Math.atan2((q[1] - p[1]) * Math.cos((p[0] + q[0]) / 2 * Math.PI / 180), q[0] - p[0]) * 180 / Math.PI);
  // Je Schenkel: Uhrzeit, mittleres Steigen, Höhe, Wind längs und Geschwindigkeit
  function etappen(F, d, x) {
    const o = [], L = x.r.log; let a = 0, t = x.t0;
    for (let l = 1; l < x.pts.length; l++) {
      const D = C.dist(x.pts[l - 1], x.pts[l]), e = L.filter(q => q[0] > a + .1 && q[0] <= a + D + .1), w = schenkel(F, d, [x.pts[l - 1], x.pts[l]], e.map(q => [q[0] - a, ...q.slice(1)]))[0]; if (!e.length) break;
      const t1 = e.at(-1)[1], m = k => e.reduce((s, q) => s + q[k], 0) / e.length; o.push({nach: kurs(x.pts[l - 1], x.pts[l]), km: D, von: t, bis: t1, steigen: m(2), hoehe: m(9), laengs: w ? w.laengs : 0, v: D / (t1 - t)}); a += D; t = t1;
    }
    return o;
  }
  // Mittel einer Größe zwischen 11 und 16 Uhr
  function mittags(P, m, d, k) { const a = P.models[m][k]; if (!a) return null; let s = 0, n = 0; for (let h = 11; h <= 16; h++) { const v = a[d * P.nh + h - P.h0]; if (v != null && Number.isFinite(+v)) { s += +v; n++; } } return n ? s / n : null; }
  // Abflugzeiten, die in allen gerechneten Modellen durchkommen und vor der Reservestunde ankommen
  function abflug(sw, bis) { const ok = sw.filter(x => x.r.every(r => r.ok && r.t <= bis)); if (!ok.length) return null; const n = ok.at(-1).t0 - ok[0].t0; return {von: ok[0].t0, bis: ok.at(-1).t0, luecke: ok.length - 1 < n / .5}; }
  // Hinweise, die nicht in die Rechnung eingehen
  function hinweise(c, elev, vortag, w, cu) { // cu: Anteil der Stunden 11 bis 16 Uhr mit Cumulus, null = unbekannt
    const o = [], f = x => Math.round(x), tief = c.top - elev;
    if (c.ws >= 25) {
      const r = c.ok && tief >= 1000 ? `Reihungen möglich${w ? `, dann etwa längs zum Wind aus ${w.aus}` : ''}. ${cu == null ? 'Ob Cumulus entsteht, steht nicht in den Daten.' : cu >= .5 ? 'Cumulus ist gerechnet, sie könnten als Wolkenstraßen sichtbar sein.' : 'Überwiegend Blauthermik gerechnet, dann ohne sichtbare Wolken.'}` : '';
      if (c.ws > 35) o.push({warn: true, t: `Starker Höhenwind (${f(c.ws)} km/h): Thermik kann zerrissen sein, Gegenwindschenkel kosten viel. ${r}`}); else if (r) o.push({t: `Höhenwind ${f(c.ws)} km/h: ${r}`});
    }
    if (vortag == null) o.push({t: 'Nasser Boden: nicht beurteilbar, der Vortag fehlt in den Daten.'});
    else if (vortag >= 2) o.push({warn: true, t: `Boden vermutlich nass: Am Vortag ${vortag.toFixed(1).replace('.', ',')} mm Regen zwischen 9 und 19 Uhr (Median der Modelle). Thermik kann später und schwächer kommen als gerechnet.`});
    else o.push({t: `Boden: am Vortag ${vortag < .1 ? 'kein nennenswerter Regen' : vortag.toFixed(1).replace('.', ',') + ' mm Regen'} zwischen 9 und 19 Uhr. Gemessene oder gerechnete Bodenfeuchte fehlt noch.`});
    return o;
  }
  /* Gespeicherter Plan gegen neue Prognose. alt und neu: {von, bis, top, ws, rain, geht, abf}. Die Schwellen sind gesetzt, nicht an Flügen geprüft. */
  function abweichung(a, b) {
    const h = t => `${t | 0}:${String(Math.round(t % 1 * 60)).padStart(2, '0')}`, n = x => Math.round(x).toLocaleString('de-DE'), k = x => x.toFixed(1).replace('.', ','), w = [];
    if (a.von != null && b.von != null) {
      if (Math.abs(b.bis - a.bis) >= 1) w.push(`Thermikende ${h(b.bis)} statt ${h(a.bis)} Uhr`);
      if (Math.abs(b.von - a.von) >= 1) w.push(`Thermikbeginn ${h(b.von)} statt ${h(a.von)} Uhr`);
      if (Math.abs(b.top - a.top) >= 300) w.push(`Arbeitshöhe ${n(b.top)} statt ${n(a.top)} m`);
    }
    if (a.km != null && b.km != null && Math.abs(b.km - a.km) >= 100) w.push(a.km ? `Streckenleistung des Tages rund ${n(Math.abs(b.km / a.km - 1) * 100)} % ${b.km < a.km ? 'niedriger' : 'höher'}` : 'Jetzt ist Streckenleistung gerechnet, vorher keine');
    if (a.ws != null && b.ws != null && Math.abs(b.ws - a.ws) >= 10) w.push(`Wind in der Höhe ${n(b.ws)} statt ${n(a.ws)} km/h`);
    if (a.rain != null && b.rain != null && Math.abs(b.rain - a.rain) >= 1) w.push(`Regen ${k(b.rain)} statt ${k(a.rain)} mm`);
    return w;
  }
  function urteil(a, b) {
    const h = t => `${t | 0}:${String(Math.round(t % 1 * 60)).padStart(2, '0')}`, g = [], w = abweichung(a, b);
    if (b.von == null) g.push('Am Startplatz ist keine nutzbare Thermik mehr vorhergesagt');
    if (!b.geht) g.push(a.geht == null ? 'Die Strecke ist mit keiner Abflugzeit zu schaffen' : a.geht ? 'Die Strecke ist mit keiner Abflugzeit mehr in allen gerechneten Modellen zu schaffen' : 'Die Strecke ist nicht in allen gerechneten Modellen zu schaffen, das war schon beim Speichern so');
    else if (!b.abf) g.push(a.geht == null ? 'Keine Abflugzeit kommt rechtzeitig vor dem Thermikende an' : a.abf ? 'Keine Abflugzeit kommt mehr rechtzeitig vor dem Thermikende an' : 'Keine Abflugzeit kommt rechtzeitig vor dem Thermikende an, das war schon beim Speichern so');
    else if (a.abf && (b.abf.von > a.abf.bis || b.abf.bis < a.abf.von)) g.push(`Der geplante Abflug passt nicht mehr, jetzt geht es zwischen ${h(b.abf.von)} und ${h(b.abf.bis)} Uhr`);
    return {haelt: !g.length, gruende: g, abweichungen: w};
  }
  return {guete, abweichung, urteil, uhr, PH, phase, span, fenster, rang, varianten, wind, schenkel, sicherheit, arbeitshoehe, abflug, hinweise, richtung, gebiet, umlauf, etappen, mittags};
})();
if (typeof module !== 'undefined') module.exports = Briefing;
