'use strict';
/* Wertet IGC-Dateien im Browser aus. Nichts wird übertragen. */
const Igc = (() => {
  const R = Math.PI / 180;
  function dist(a, b) { const x = (b.lo - a.lo) * Math.cos((a.la + b.la) / 2 * R), y = b.la - a.la; return Math.hypot(x, y) * 111.195; }
  function parse(txt) {
    let date = null, type = '', last = -1, add = 0; const fx = [];
    for (const l of txt.split(/\r?\n/)) {
      let m;
      if (l[0] === 'B' && (m = /^B(\d\d)(\d\d)(\d\d)(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])([AV])(-\d{4}|\d{5})(-\d{4}|\d{5})/.exec(l))) {
        let t = +m[1] * 3600 + +m[2] * 60 + +m[3]; if (t + add < last - 43200) add += 86400; t += add; if (t <= last) continue; // Tageswechsel, doppelte Zeiten
        const la = (+m[4] + m[5] / 6e4) * (m[6] === 'S' ? -1 : 1), lo = (+m[7] + m[8] / 6e4) * (m[9] === 'W' ? -1 : 1); if (!la && !lo) continue;
        const f = {t, la, lo, p: +m[11], g: +m[12]}, q = fx.at(-1); if (q && dist(q, f) / (t - q.t) * 3600 > 450) continue; // Ausreißer
        fx.push(f); last = t;
      } else if (!date && (m = /^HFDTE(?:DATE:)?\s*(\d\d)(\d\d)(\d\d)/i.exec(l))) date = `20${m[3]}-${m[2]}-${m[1]}`;
      else if ((m = /^HFGTYGLIDERTYPE:?\s*(.*)$/i.exec(l))) type = m[1].trim();
    }
    if (!date || fx.length < 100) throw Error('keine lesbare IGC-Datei');
    const gps = fx.filter(f => f.g !== 0).length > fx.length * .8; for (const f of fx) f.z = gps ? f.g : f.p;
    return {date, type, fx};
  }
  function circles(fx) { // Kreisflug: mindestens 6 Grad je Sekunde über 30 s, Abschnitte ab 45 s
    const n = fx.length, cum = new Float64Array(n); let h0 = null;
    for (let i = 1; i < n; i++) {
      const a = fx[i - 1], b = fx[i], dx = (b.lo - a.lo) * Math.cos(a.la * R), dy = b.la - a.la; let d = 0;
      if (dx || dy) { const h = Math.atan2(dx, dy) / R; if (h0 != null) d = ((h - h0 + 540) % 360) - 180; h0 = h; } cum[i] = cum[i - 1] + d;
    }
    const on = new Array(n); let a = 0, b = 0;
    for (let i = 0; i < n; i++) { while (fx[a].t < fx[i].t - 15) a++; while (b < n - 1 && fx[b + 1].t <= fx[i].t + 15) b++; const dt = fx[b].t - fx[a].t; on[i] = dt > 10 && Math.abs(cum[b] - cum[a]) / dt > 6; }
    const S = []; for (let i = 0; i < n; i++) if (on[i]) { const s = S.at(-1); if (s && fx[i].t - fx[s[1]].t < 25) s[1] = i; else S.push([i, i]); }
    return S.filter(([i, j]) => fx[j].t - fx[i].t >= 45);
  }
  function route(fx, i0, i1) { // längste Strecke mit festem Anfang und Ende und bis zu fünf Wendepunkten
    const m = Math.min(300, i1 - i0 + 1), P = Array.from({length: m}, (_, k) => fx[Math.round(i0 + (i1 - i0) * k / (m - 1))]); let D = P.map(p => dist(P[0], p));
    for (let l = 0; l < 5; l++) D = P.map((p, j) => { let b = D[j]; for (let i = 0; i < j; i++) b = Math.max(b, D[i] + dist(P[i], p)); return b; }); return D[m - 1];
  }
  function evaluate(txt, w = null) { // w: {ab, an} der Wertung in Sekunden UTC seit Mitternacht, an fehlt ohne Zielankunft, dazu km und kmh. Dann zählt nur dieser Abschnitt, sonst alles vom ersten bis zum letzten Aufwind
    let ganz, {date, type, fx} = typeof txt === 'string' ? parse(txt) : {...txt, fx: txt.p.map(([t, la, lo, z]) => ({t, la, lo, z}))}, C = circles(w ? (ganz = fx, fx = fx.filter(f => f.t >= w.ab && f.t <= (w.an ?? 1e9))) : ganz = fx).filter(([i, j]) => fx[j].z > fx[i].z - 200), o = {date, type, dur: (ganz.at(-1).t - ganz[0].t) / 3600, ort: [ganz[0].la, ganz[0].lo], von: ganz[0].t, bis: ganz.at(-1).t}; // ohne steile Abstiege
    if (C.length < 3) return w ? {...o, w: w.kmh ? 'ziel' : 'offen', why: `${w.kmh ? '' : 'nicht im Ziel, '}nach dem Abflug zu wenig Kreisflug für eine Auswertung${w.km ? ` (gewertet ${Math.round(w.km)} km)` : ''}`} : {...o, why: 'zu wenig Kreisflug'};
    const a = w ? 0 : C[0][0], b = w ? fx.length - 1 : C.at(-1)[1], T = fx[b].t - fx[a].t; let gain = 0, tc = 0; for (const [i, j] of C) { gain += fx[j].z - fx[i].z; tc += fx[j].t - fx[i].t; }
    const H = C.map(([, j]) => fx[j].z).sort((x, y) => x - y); o.hoch = H[H.length >> 1]; o.climb = gain / tc; o.share = tc / T; o.km = w?.km || route(fx, a, b); o.v = w?.kmh || o.km / T * 3600; if (w) o.w = w.kmh ? 'ziel' : 'offen';
    if (o.climb > 0) { const t = T - (fx[b].z - fx[a].z) / o.climb; o.vn = o.km / Math.max(t, T / 2) * 3600; } // Höhengewinn herausgerechnet
    if (o.km < 100) o.why = 'unter 100 km'; else if (o.climb < .3) o.why = 'kaum Steigen im Kreis'; else if (o.share < .12) o.why = 'überwiegend ohne Kreisen (Hang, Welle, Aufreihung)';
    return o;
  }
  return {parse, evaluate};
})();
if (typeof module !== 'undefined') module.exports = Igc;
