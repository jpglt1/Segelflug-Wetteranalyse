'use strict';
/* Lufträume (openAIP) und Landewiesen (landewiesen.streckenflug.at): laden, je Tag auf 1-km-Zellen rastern, abfragen. Läuft in Browser und Node. */
const Luft = (() => {
  const FEIN = 3, ABST = 50; // Zellen je 3-km-Geländezelle und Kante; Höhenabstand zu jeder Luftraumgrenze in m
  const FREIGABE = new Set(['A', 'B', 'C', 'D', 'CTR', 'P']), BESCHR = new Set(['R', 'T']);
  let A = null, stand = 0, W = [], eigen = 0, vor = null; // eigen: Nummer der geladenen Wettbewerbsdatei, 0 = openAIP
  const rahmen = A => { for (const a of A) { a.x0 = a.y0 = 1e9; a.x1 = a.y1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { a.x0 = Math.min(a.x0, a.p[i]); a.x1 = Math.max(a.x1, a.p[i]); a.y0 = Math.min(a.y0, a.p[i + 1]); a.y1 = Math.max(a.y1, a.p[i + 1]); } } };
  let nr = 0; const wechsel = L => { if (!eigen) vor = A; if (L) { rahmen(L); A = L; eigen = ++nr; } else { A = vor; eigen = 0; } }; // Lufträume des Wettbewerbs statt openAIP, null stellt zurück
  const use = (l, w) => { A = l?.a || null; stand = l?.stand || 0; W = (w || []).map(([name, kat, jahr, lat, lon, z, dir, len, desc]) => ({name, kat, jahr, lat, lon, z, dir, len, desc, wiese: true})); if (A) rahmen(A); };
  const load = async () => { const j = f => fetch(f).then(r => r.ok ? r.json() : null).catch(() => null); use(...await Promise.all([j('luftraum.json'), j('landewiesen.json')])); };
  const wtag = day => { const [y, m, d] = day.split('-').map(Number); return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; };
  // sperrt: wird umflogen; sonst nur Hinweis. set.air: 2 = alles, 1 = nur Freigabepflichtiges und Verbote, 0 = nichts
  const sperrt = (a, wd, set) => set.air > 0 && (FREIGABE.has(a.k) ? !!(a.w >> wd & 1) : BESCHR.has(a.k) ? set.air > 1 && !!(a.w >> wd & 1) : a.k === 'TMZ' && !set.xpdr);
  const lim = (a, z) => [a.g & 1 ? a.lo + z : a.lo, a.g & 2 ? a.hi + z : a.hi];
  function free(b) { // freie Höhenbänder [von, bis, ...] zwischen den gesperrten
    b.sort((p, q) => p[0] - q[0]); const o = []; let u = 0; for (const [l, h] of b) { if (l - ABST > u) o.push(u, l - ABST); u = Math.max(u, h + ABST); } o.push(u, 1e5); return o;
  }
  function grid(T, day, set) {
    if (!T || !A || !set.air) return null; const wd = wtag(day), key = [wd, set.air, set.xpdr, eigen].join(); T.luft ||= {}; if (T.luft[key]) return T.luft[key];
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
  /* OpenAir-Datei: Klasse AC, Name AN, Grenzen AL und AH, Punkte DP, Bögen DA und DB, Kreise DC */
  function openair(text) {
    const o = [], KL = {A: 'A', B: 'B', C: 'C', D: 'D', CTR: 'CTR', R: 'R', P: 'P', GP: 'P', Q: 'Q', TMZ: 'TMZ', RMZ: 'RMZ', T: 'T', TRA: 'T', TSA: 'T', ATZ: 'ATZ'}; let c = null, mitte = null, dreh = 1; const fremd = []; // fremd: nicht übernommene Einträge, werden angezeigt. E, F, G sowie W, GS und GSEC (Segelfluggebiete) beschränken nicht, leere Vorlagen zählen nicht
    const NM = 1.852, G = Math.PI / 180, ort = s => { const m = /(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?(?::(\d+(?:\.\d+)?))?\s*([NS])[\s,]*(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?(?::(\d+(?:\.\d+)?))?\s*([EW])/i.exec(s); if (!m) return null; const g = (a, b, c, h) => (+a + (+b || 0) / 60 + (+c || 0) / 3600) * (/[SW]/i.test(h) ? -1 : 1); return [g(m[1], m[2], m[3], m[4]), g(m[5], m[6], m[7], m[8])]; };
    const von = (m, r, w) => [m[0] + r * Math.cos(w * G) / 111.2, m[1] + r * Math.sin(w * G) / 111.2 / Math.cos(m[0] * G)], weg = (m, p) => { const y = (p[0] - m[0]) * 111.2, x = (p[1] - m[1]) * 111.2 * Math.cos(m[0] * G); return [Math.hypot(x, y), (Math.atan2(x, y) / G + 360) % 360]; }, dazu = p => c.p.push(+p[1].toFixed(5), +p[0].toFixed(5));
    const bogen = (r, a, b) => { let d = ((b - a) * dreh + 720) % 360; if (d < .01) d = 360; const n = Math.max(2, Math.ceil(d / 5)); for (let i = 0; i <= n; i++) dazu(von(mitte, r, a + dreh * d * i / n)); };
    const hoch = s => { s = s.trim().toUpperCase(); if (/^(GND|SFC|SURFACE|0)\b/.test(s)) return [0, 1]; if (/^UNL/.test(s)) return [3e4, 0]; let m = /^FL\s*(\d+)/.exec(s); if (m) return [m[1] * 30.48, 0]; m = /(\d+(?:\.\d+)?)\s*(M\b|M(?=\s|MSL|AGL|$)|FT|F)?/.exec(s); return m ? [m[1] * (/^M/.test(m[2] || '') ? 1 : .3048), /AGL|GND|SFC|ASFC/.test(s) ? 1 : 0] : null; };
    const fertig = () => { if (!c) return; if (c.k && c.p.length >= 6 && c.l && c.h) o.push({n: c.n || 'ohne Namen', k: c.k, lo: Math.round(c.l[0]), hi: Math.round(c.h[0]), g: c.l[1] | c.h[1] << 1, w: 127, p: c.p}); else if (c.k || !/^(E|F|G|W|GS|GSEC)$/i.test(c.roh.trim())) if (c.n !== 'COLORENTRY' && (c.n || c.p.length || c.l || c.h)) fremd.push(`${c.n || 'ohne Namen'} (${c.roh.trim()})`); c = null; };
    for (const roh of text.split(/\r?\n/)) {
      const z = roh.replace(/^\s*\*.*$/, '').replace(/\s+\*.*$/, '').trim(), m = /^(AC|AY|AN|AL|AH|DP|DA|DB|DC|V)\s+(.*)$/i.exec(z); if (!m) continue; const b = m[1].toUpperCase(), r = m[2];
      if (b === 'AC') { fertig(); c = {k: KL[r.trim().toUpperCase()] || null, p: [], roh: r}; mitte = null; dreh = 1; continue; } if (!c) continue;
      if (b === 'AY') c.k = KL[r.trim().toUpperCase()] || c.k; else if (b === 'AN') c.n = r.trim(); else if (b === 'AL') c.l = hoch(r); else if (b === 'AH') c.h = hoch(r); else if (b === 'V') { if (/^D\s*=/i.test(r)) dreh = /-/.test(r) ? -1 : 1; else if (/^X\s*=/i.test(r)) mitte = ort(r); }
      else if (b === 'DP') { const p = ort(r); if (p) dazu(p); } else if (mitte && b === 'DC') { const q = dreh; dreh = 1; bogen(+r * NM, 0, 360); dreh = q; } else if (mitte && b === 'DA') { const [q, x, y] = r.split(',').map(Number); if ([q, x, y].every(Number.isFinite)) bogen(q * NM, x, y); }
      else if (mitte && b === 'DB') { const i = r.search(/[EW]/i), p = ort(r.slice(0, i + 1)), q = ort(r.slice(i + 1)); if (p && q) { const [d, x] = weg(mitte, p); bogen(d, x, weg(mitte, q)[1]); } }
    }
    fertig(); return {a: o, fehler: fremd};
  }
  return {use, wechsel, openair, get eigen() { return !!eigen; }, load, grid, zelle, bands, query, sperrt, wtag, wiesen: kat => W.filter(w => kat === 'AB' || w.kat === kat), get da() { return !!A; }, get stand() { return stand; }, get anzahlWiesen() { return W.length; }, ABST};
})();
if (typeof module !== 'undefined') module.exports = Luft;
