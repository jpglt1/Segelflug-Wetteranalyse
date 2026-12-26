'use strict';
/* Lufträume (openAIP) und Landewiesen (landewiesen.streckenflug.at): laden, je Tag auf 1-km-Zellen rastern, abfragen. Läuft in Browser und Node. */
const Luft = (() => {
  const FEIN = 3, ABST = 50; // Zellen je 3-km-Geländezelle und Kante; Höhenabstand zu jeder Luftraumgrenze in m
  const FREIGABE = new Set(['A', 'B', 'C', 'D', 'CTR', 'P']), BESCHR = new Set(['R', 'T']);
  let A = null, stand = 0, W = [];
  const use = (l, w) => { A = l?.a || null; stand = l?.stand || 0; W = (w || []).map(([name, kat, jahr, lat, lon, z, dir, len, desc]) => ({name, kat, jahr, lat, lon, z, dir, len, desc, wiese: true})); if (A) for (const a of A) { a.x0 = a.y0 = 1e9; a.x1 = a.y1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { a.x0 = Math.min(a.x0, a.p[i]); a.x1 = Math.max(a.x1, a.p[i]); a.y0 = Math.min(a.y0, a.p[i + 1]); a.y1 = Math.max(a.y1, a.p[i + 1]); } } };
  const load = async () => { const j = f => fetch(f).then(r => r.ok ? r.json() : null).catch(() => null); use(...await Promise.all([j('luftraum.json'), j('landewiesen.json')])); };
  const wtag = day => { const [y, m, d] = day.split('-').map(Number); return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; };
  // sperrt: wird umflogen; sonst nur Hinweis. set.air: 2 = alles, 1 = nur Freigabepflichtiges und Verbote, 0 = nichts
  const sperrt = (a, wd, set) => set.air > 0 && (FREIGABE.has(a.k) ? !!(a.w >> wd & 1) : BESCHR.has(a.k) ? set.air > 1 && !!(a.w >> wd & 1) : a.k === 'TMZ' && !set.xpdr);
  const lim = (a, z) => [a.g & 1 ? a.lo + z : a.lo, a.g & 2 ? a.hi + z : a.hi];
  function free(b) { // freie Höhenbänder [von, bis, ...] zwischen den gesperrten
    b.sort((p, q) => p[0] - q[0]); const o = []; let u = 0; for (const [l, h] of b) { if (l - ABST > u) o.push(u, l - ABST); u = Math.max(u, h + ABST); } o.push(u, 1e5); return o;
  }
  function grid(T, day, set) {
    if (!T || !A || !set.air) return null; const wd = wtag(day), key = [wd, set.air, set.xpdr].join(); T.luft ||= {}; if (T.luft[key]) return T.luft[key];
    const n = T.n * FEIN, id = new Uint16Array(n * n), combo = [[]], next = new Map(), dy = (T.la1 - T.la0) / n, dx = (T.lo1 - T.lo0) / n;
    A.forEach((a, ai) => {
      if (a.x1 < T.lo0 || a.x0 > T.lo1 || a.y1 < T.la0 || a.y0 > T.la1 || !sperrt(a, wd, set)) return; const p = a.p, m = p.length;
      for (let j = Math.max(0, Math.floor((a.y0 - T.la0) / dy)); j <= Math.min(n - 1, Math.floor((a.y1 - T.la0) / dy)); j++) {
        const la = T.la0 + (j + .5) * dy, X = []; for (let q = 0, r = m - 2; q < m; r = q, q += 2) if (p[q + 1] > la !== p[r + 1] > la) X.push(p[q] + (la - p[q + 1]) * (p[r] - p[q]) / (p[r + 1] - p[q + 1])); X.sort((s, t) => s - t);
        for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - T.lo0) / dx - .5)); i <= Math.min(n - 1, Math.floor((X[k + 1] - T.lo0) / dx - .5)); i++) {
          const c = j * n + i, zq = a.g ? Math.round(T.mid[(j / FEIN | 0) * T.n + (i / FEIN | 0)] / 5) : 0, nk = id[c] * 4194304 + ai * 64 + Math.min(63, zq); let v = next.get(nk);
          if (v == null) { v = combo.length; if (v > 65535) throw Error('zu viele Luftraumkombinationen'); combo.push([...combo[id[c]], lim(a, zq * 100)]); next.set(nk, v); } id[c] = v;
        }
      }
    });
    return T.luft[key] = {n, id, combo, memo: new Map(), la0: T.la0, lo0: T.lo0, dy, dx, wd, f: combo.map(b => free([...b]))};
  }
  const zelle = (G, la, lo) => { const j = Math.floor((la - G.la0) / G.dy), i = Math.floor((lo - G.lo0) / G.dx); return j < 0 || i < 0 || j >= G.n || i >= G.n ? 0 : G.id[j * G.n + i]; };
  function bands(G, a, b, c) { // Bänder, die in allen drei Zellen frei sind
    if (a === b && b === c) return G.f[a]; const k = (a * 65536 + b) * 65536 + c; let v = G.memo.get(k); if (!v) G.memo.set(k, v = free([...G.combo[a], ...G.combo[b], ...G.combo[c]])); return v;
  }
  function inside(a, la, lo) { if (lo < a.x0 || lo > a.x1 || la < a.y0 || la > a.y1) return false; const p = a.p; let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > la !== p[j + 1] > la && lo < (p[j] - p[i]) * (la - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }
  const query = (la, lo, z = 0) => (A || []).filter(a => inside(a, la, lo)).map(a => ({a, lim: lim(a, z)})).sort((p, q) => p.lim[0] - q.lim[0]);
  return {use, load, grid, zelle, bands, query, sperrt, wtag, wiesen: kat => W.filter(w => kat === 'AB' || w.kat === kat), get da() { return !!A; }, get stand() { return stand; }, get anzahlWiesen() { return W.length; }, ABST};
})();
if (typeof module !== 'undefined') module.exports = Luft;
