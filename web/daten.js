'use strict';
/* Lädt die täglich berechneten Rasterdaten und baut daraus für einen beliebigen Platz Modellvergleich, Streckenfelder und Gelände. */
const Daten = (() => {
  const R = 11, N = 2 * R + 1, PT = {climb: .05, top: 20, ws: 1, gust: 1, rain: .1, cape: 20, low: 1, mid: 1, high: 1, cu: 1, hf: 4}; // Fenster: 11 Rasterpunkte (rund 300 km) in jede Richtung
  const bytes = t => { const b = atob(t), o = new Uint8Array(b.length); for (let i = 0; i < o.length; i++) o[i] = b.charCodeAt(i); return o; };
  // Gebiete: Europa und das Testgebiet Namibia, jedes mit eigenem Datenordner
  const GEB = [{id: 'namibia', name: 'Namibia', dir: 'daten-namibia', gel: 'gelaende-namibia', la: [-28.5, -19.1], lo: [13, 23.5]}, {id: 'europa', dir: 'daten', gel: 'gelaende'}], idx = {};
  const gebiet = p => GEB.find(g => !g.la || p.lat >= g.la[0] && p.lat <= g.la[1] && p.lon >= g.lo[0] && p.lon <= g.lo[1]);
  async function json(path, fehlt) { // fehlt: Kachel ohne Land gibt es nicht
    const r = await fetch(path); if (r.status === 404 && fehlt) return null; if (!r.ok) throw Error(path + ': ' + r.status); return r.json();
  }
  const index = (g = GEB[1]) => idx[g.dir] ||= json(`${g.dir}/index.json`).then(I => Object.assign(I, {g})).catch(e => { delete idx[g.dir]; throw e; });
  const y = (I, la) => (la - I.la0) / I.dla, x = (I, lo) => (lo - I.lo0) / I.dlo;
  const inside = (I, p) => { const a = y(I, p.lat), b = x(I, p.lon); return a >= 0 && b >= 0 && a <= I.nla - 1 && b <= I.nlo - 1; };
  function zone(I, p) { // Zeitzone des nächsten Landpunkts
    const j = Math.round(y(I, p.lat)), i = Math.round(x(I, p.lon)); let b = 0, bd = 1e9;
    for (let a = Math.max(0, j - 3); a <= Math.min(I.nla - 1, j + 3); a++) for (let c = Math.max(0, i - 3); c <= Math.min(I.nlo - 1, i + 3); c++) { const z = I.zi[a * I.nlo + c], d = (a - j) ** 2 + (c - i) ** 2; if (z >= 0 && d < bd) { bd = d; b = z; } }
    return I.zonen[b];
  }
  function offset(day, tz) { // Stunden Ortszeit minus UTC am Mittag
    const q = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', day: 'numeric', hour: 'numeric'}).formatToParts(new Date(day + 'T12:00:00Z')).map(p => [p.type, +p.value])); return q.hour - 12;
  }
  // Zeile im Raster je lokaler Stunde, -1 wenn nicht gerechnet
  const rows = (I, days, tz, h0, nh) => days.flatMap((day, d) => { const o = offset(day, tz); return Array.from({length: nh}, (_, h) => { const u = h0 + h - o - I.h0; return u >= 0 && u < I.nh ? d * I.nh + u : -1; }); });
  async function point(I, p, tz) {
    const h0 = 7, nh = 15, rw = rows(I, I.days, tz, h0, nh), models = {}, near = I.orte.find(o => Core.dist([o.lat, o.lon], [p.lat, p.lon]) < 2);
    let T, w;
    if (near) { T = await json(`${I.g.dir}/o/${near.id}.json`); w = [[0, 1]]; }
    else {
      const a = y(I, p.lat), b = x(I, p.lon), j = Math.min(I.nla - 2, a | 0), i = Math.min(I.nlo - 2, b | 0), tj = j / I.kp | 0, ti = i / I.kp | 0, nx = Math.min(I.kp + 1, I.nlo - ti * I.kp), k = (j - tj * I.kp) * nx + i - ti * I.kp, fy = a - j, fx = b - i;
      T = await json(`${I.g.dir}/p/${tj}_${ti}.json`, true) || {}; w = [[k, (1 - fy) * (1 - fx)], [k + 1, (1 - fy) * fx], [k + nx, fy * (1 - fx)], [k + nx + 1, fy * fx]];
    }
    for (const m in T) {
      const M = T[m], cells = near ? 1 : M.zs.length, zs = near ? [M.zs] : M.zs, o = {init: I.init[m]}, PM = Object.keys(PT).filter(k => M[k]), B = Object.fromEntries(PM.map(k => [k, bytes(M[k])])); let z = 0, zw = 0, any = false;
      for (const [k, g] of w) if (zs[k] != null) { z += zs[k] * g; zw += g; } o.elev = zw ? Math.round(z / zw) : 0;
      for (const k of PM) o[k] = rw.map(r => { if (r < 0) return null; let s = 0, g = 0; for (const [c, q] of w) { const v = B[k][r * cells + c]; if (v !== 255) { s += v * q; g += q; } } return g > .5 ? s / g * (k === 'top' && I.tope || PT[k]) : null; });
      any = o.climb.some(v => v != null); if (any) models[m] = o;
    }
    return {id: p.id, name: p.name, lat: p.lat, lon: p.lon, tz, days: I.days, h0, nh, generated: I.generated, models, eigen: I.eigen || [], gebiet: I.g.id, exact: !!near};
  }
  /* Fürs Flugbuch: alle Modelle je Schenkel und Stunde (Ortszeit), gemittelt über Punkte im Abstand von rund 25 km. Höhe über Grund in m, Wolken in %, Wärmestrom in W/m².
     null, wenn die Kacheln inzwischen zu einem anderen Lauf gehören als die geladene Prognose */
  async function schenkel(platz, tz, pts, day, generated, von = 9, bis = 19) {
    const g = gebiet(platz), frisch = async () => { const J = await json(`${g.dir}/index.json`); return J.generated === generated ? Object.assign(J, {g}) : null; }, I = await frisch(); if (!I) return null; const t = I.days.indexOf(day), K = {hoehe: ['top', 0], steigen: ['climb', 2], wind: ['ws', 0], regen: ['rain', 1], tief: ['low', 0], mittel: ['mid', 0], hoch: ['high', 0], waerme: ['hf', 0]}, L = []; if (t < 0) return null;
    for (let l = 1; l < pts.length; l++) {
      const a = pts[l - 1], b = pts[l], n = Math.max(1, Math.round(Core.dist(a, b) / 25)), Q = []; for (let k = 0; k < n; k++) { const f = (k + .5) / n, p = {lat: a[0] + (b[0] - a[0]) * f, lon: a[1] + (b[1] - a[1]) * f}; if (inside(I, p)) Q.push(await point(I, p, tz)); }
      const M = {}; for (const m of new Set(Q.flatMap(q => Object.keys(q.models)))) for (const k in K) {
        const z = []; for (let h = von; h <= bis; h++) { const V = Q.map(q => { const o = q.models[m], v = o?.[K[k][0]]?.[t * q.nh + h - q.h0]; return v == null ? null : k === 'hoehe' ? Math.max(0, v - o.elev) : v; }).filter(v => v != null); z.push(V.length ? +(V.reduce((s, v) => s + v, 0) / V.length).toFixed(K[k][1]) : null); }
        if (z.some(v => v != null)) (M[m] ||= {})[k] = z;
      }
      L.push({punkte: Q.length, modelle: M});
    }
    return await frisch() ? {von, bis, eigen: I.eigen || [], schenkel: L} : null;
  }
  async function tiles(I, dir, j0, i0) { // alle Kacheln, die das Fenster berühren
    const L = [], K = I.kachel; for (let a = Math.max(0, Math.floor(j0 / K)); a * K < Math.min(I.nla, j0 + N); a++) for (let b = Math.max(0, Math.floor(i0 / K)); b * K < Math.min(I.nlo, i0 + N); b++) L.push([a, b]);
    return (await Promise.all(L.map(async ([a, b]) => ({j: a * K, i: b * K, d: await json(`${dir}/${a}_${b}.json`, true)})))).filter(t => t.d);
  }
  async function fields(I, tz, j0, i0) {
    const T = await tiles(I, I.g.dir + '/s', j0, i0), h0 = 8, nh = 13, days = I.days.slice(0, I.fd), rw = rows(I, days, tz, h0, nh);
    return I.felder.map(m => {
      const F = {tope: I.tope || 20, model: m, init: I.init[m], days, h0, nh, generated: I.generated, n: N, lats: Array.from({length: N}, (_, k) => I.la0 + (j0 + k) * I.dla), lons: Array.from({length: N}, (_, k) => I.lo0 + (i0 + k) * I.dlo), zs: new Float32Array(N * N)};
      for (const k of ['climb', 'top', 'u', 'v']) F[k] = new Uint8Array(rw.length * N * N).fill(255);
      for (const {j, i, d} of T) {
        const S = d[m], nx = Math.min(I.kachel, I.nlo - i), ny = Math.min(I.kachel, I.nla - j), sz = nx * ny, B = {}; for (const k of ['climb', 'top', 'u', 'v']) B[k] = bytes(S[k]);
        const H = Object.entries(S.wind || {}).map(([h, uv]) => [((F.wind ||= {})[h] ||= uv.map(() => new Uint8Array(rw.length * N * N).fill(255))), uv.map(bytes)]); // Wind je Höhe, nur fürs Flugbuch
        for (let a = 0; a < ny; a++) for (let b = 0; b < nx; b++) {
          const y = j + a - j0, x = i + b - i0; if (y < 0 || x < 0 || y >= N || x >= N) continue; F.zs[y * N + x] = S.zs[a * nx + b];
          for (let t = 0; t < rw.length; t++) if (rw[t] >= 0) for (const k in B) F[k][t * N * N + y * N + x] = B[k][rw[t] * sz + a * nx + b];
          for (const [Z, Q] of H) for (let t = 0; t < rw.length; t++) if (rw[t] >= 0) Q.forEach((q, e) => { Z[e][t * N * N + y * N + x] = q[rw[t] * sz + a * nx + b]; });
        }
      }
      return F;
    });
  }
  async function terrain(I, j0, i0) {
    const T = await tiles(I, I.g.gel, j0, i0), f = I.fein, n = N * f, la0 = I.la0 + (j0 - .5) * I.dla, lo0 = I.lo0 + (i0 - .5) * I.dlo;
    const O = {n, la0, la1: la0 + N * I.dla, lo0, lo1: lo0 + N * I.dlo, hi: new Uint8Array(n * n), mid: new Uint8Array(n * n), lo: new Uint8Array(n * n)};
    for (const {j, i, d} of T) for (const k of ['hi', 'mid', 'lo']) {
      const B = bytes(d[k]); for (let a = 0; a < d.ny; a++) { const y = (j - j0) * f + a; if (y < 0 || y >= n) continue; for (let b = 0; b < d.nx; b++) { const x = (i - i0) * f + b; if (x >= 0 && x < n) O[k][y * n + x] = B[a * d.nx + b]; } }
    }
    return O;
  }
  async function load(p) { // null: Platz liegt außerhalb des gerechneten Gebiets
    const I = await index(gebiet(p)); if (!inside(I, p)) return null;
    const tz = zone(I, p), j0 = Math.round(y(I, p.lat)) - R, i0 = Math.round(x(I, p.lon)) - R, [a, b, c] = await Promise.all([point(I, p, tz), fields(I, tz, j0, i0), terrain(I, j0, i0)]);
    if (!Object.keys(a.models).length) return null; // offenes Meer
    return {point: a, fields: b, terrain: c};
  }
  /* Ohne Wetterlauf: nur Gelände, Zeitzone und ein leeres Feld in den Maßen des Rasters. Das Raster Europa steht hier fest, falls noch nie gerechnet wurde */
  const RASTER = {la0: 39, dla: .27, nla: 68, lo0: -7, dlo: .4, nlo: 73, kachel: 12, fein: 10};
  async function leer(p) {
    const g = gebiet(p), I = await index(g).catch(() => g.id === 'europa' ? {...RASTER, g} : null); if (!I || !inside(I, p)) return null;
    const j0 = Math.round(y(I, p.lat)) - R, i0 = Math.round(x(I, p.lon)) - R, T = await terrain(I, j0, i0), f = I.fein, zs = Float32Array.from({length: N * N}, (_, k) => T.mid[((k / N | 0) * f + (f >> 1)) * T.n + k % N * f + (f >> 1)] * 20), z = () => new Uint8Array(0);
    return {point: {id: p.id, name: p.name, lat: p.lat, lon: p.lon, tz: I.zi ? zone(I, p) : 'Europe/Berlin', days: [], h0: 7, nh: 15, generated: 0, models: {}, eigen: [], gebiet: g.id, exact: true}, terrain: T,
      fields: [{tope: 20, model: 'hand', init: null, days: [], h0: 8, nh: 13, generated: 0, n: N, lats: Array.from({length: N}, (_, k) => I.la0 + (j0 + k) * I.dla), lons: Array.from({length: N}, (_, k) => I.lo0 + (i0 + k) * I.dlo), zs, climb: z(), top: z(), u: z(), v: z()}]};
  }
  return {load, leer, index, gebiet, offset, schenkel};
})();
if (typeof module !== 'undefined') module.exports = Daten;
