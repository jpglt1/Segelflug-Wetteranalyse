'use strict';
/* Flugbuch: Kennwerte einer Prognose, die nach dem Flug prüfbar bleiben sollen. Ohne Anzeige, läuft in Browser und Node. */
const Flugbuch = (() => {
  const C = typeof Core !== 'undefined' ? Core : require('./core.js'), av = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, r = (x, k = 2) => x == null || !Number.isFinite(x) ? null : +x.toFixed(k);
  const VON = 13, BIS = 17; // Ortszeit, dieselbe Festlegung wie bei der ersten Prüfung an 17 Wettbewerbstagen
  // Mittel entlang der Strecke alle 10 km und jede Stunde, je Modell
  function strecke(F, d, pts) {
    const c = [], h = [], w = []; for (let l = 1; l < pts.length; l++) { const p = pts[l - 1], q = pts[l], n = Math.max(1, Math.round(C.dist(p, q) / 10)); for (let k = 0; k < n; k++) for (let t = VON; t <= BIS; t++) { const f = (k + .5) / n, b = C.at(F, d, t, p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f); if (b) { c.push(b[0]); h.push(Math.max(0, b[1] - b[4])); w.push(Math.hypot(b[2], b[3])); } } }
    return {modell: F.model, steigen: r(av(c)), hoehe: r(av(h), 0), wind: r(av(w), 1), punkte: c.length};
  }
  function platz(P, m, day) { // Wolken und Regen gibt es nur am Platz. Schirm: mittelhohe Wolken oder die Hälfte der hohen
    const M = P.models[m], k = P.days.indexOf(day); if (!M || k < 0) return null; const S = f => { const o = []; for (let t = VON; t <= BIS; t++) { const v = f(k * P.nh + t - P.h0); if (v != null && Number.isFinite(v)) o.push(v); } return o; }, g = q => i => M[q]?.[i];
    return {modell: m, tief: r(av(S(g('low'))), 0), mittel: r(av(S(g('mid'))), 0), hoch: r(av(S(g('high'))), 0), schirm: r(av(S(i => M.mid?.[i] == null && M.high?.[i] == null ? null : Math.max(M.mid?.[i] || 0, (M.high?.[i] || 0) / 2))), 0), regen: r(S(g('rain')).reduce((x, y) => x + y, 0), 1), steigen: r(av(S(g('climb'))))};
  }
  function kennwerte(Fs, d, pts, P, day) {
    const je = Fs.map(F => strecke(F, d, pts)).filter(x => x.punkte), am = Object.keys(P.models).map(m => platz(P, m, day)).filter(Boolean), sch = am.filter(x => je.some(q => q.modell === x.modell || /^icon/.test(q.modell) && /^icon/.test(x.modell))), m = k => av(je.map(x => x[k]).filter(v => v != null)), h = m('hoehe'), w = m('wind'), s = je.map(x => x.steigen).filter(v => v != null);
    return {steigen: r(m('steigen')), hoehe: r(h, 0), wind: r(w, 1), windJeKm: h > 0 ? r(w / (h / 1000), 1) : null, streuung: s.length > 1 ? r(Math.max(...s) - Math.min(...s)) : null, schirm: r(av(sch.map(x => x.schirm).filter(v => v != null)), 0), je, platz: am};
  }
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  // Rohfelder des Tages, damit sich eine spätere Rechnung an derselben Prognose prüfen lässt
  const felder = (Fs, d) => Fs.map(F => { const z = F.nh * F.n * F.n, t = a => b64(a.subarray(d * z, (d + 1) * z)); return {model: F.model, init: F.init, tope: F.tope || 20, h0: F.h0, nh: F.nh, n: F.n, lats: [...F.lats].map(x => r(x, 4)), lons: [...F.lons].map(x => r(x, 4)), zs: [...F.zs].map(x => Math.round(x)), climb: t(F.climb), top: t(F.top), u: t(F.u), v: t(F.v), ...(F.wind ? {wind: Object.fromEntries(Object.entries(F.wind).map(([h, uv]) => [h, uv.map(t)]))} : {})}; });
  /* Je Gruppe (Aufgabe oder Platz und Tag) zählt die letzte Prognose, die vor der Grenze gespeichert wurde */
  function paare(L) {
    const G = {}; for (const p of L.prognosen) (G[p.gruppe] ||= []).push(p);
    return Object.entries(G).map(([g, A]) => { const gut = A.filter(p => p.gespeichert < p.grenze).sort((a, b) => a.gespeichert - b.gespeichert), p = gut.at(-1) || A.at(-1); return {gruppe: g, p, rechtzeitig: gut.length > 0, n: A.length, e: L.ergebnisse[g] || {}}; }).sort((a, b) => b.p.tag.localeCompare(a.p.tag));
  }
  return {kennwerte, felder, paare};
})();
if (typeof module !== 'undefined') module.exports = Flugbuch;
