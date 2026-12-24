'use strict';
/* Rechenkern: Polare, Sollfahrt, Tagespotenzial, Streckensimulation. Läuft in Browser und Node. */
const Core = (() => {
  const R = Math.PI / 180;
  const G = typeof GLIDERS !== 'undefined' ? GLIDERS : require('./gliders.js'), STD = 'Ventus 3 / 3M (18 m)', shp = {};
  function shapeOf(type) { // Parabel durch die drei Polarenpunkte
    type = G[type] ? type : STD; if (shp[type]) return shp[type];
    const g = G[type], [x1, y1, x2, y2, x3, y3] = g[3], d = (x1 - x2) * (x1 - x3) * (x2 - x3);
    return shp[type] = {ref: g[1] / g[2], a: (x3 * (y2 - y1) + x2 * (y1 - y3) + x1 * (y3 - y2)) / d, b: (x3 ** 2 * (y1 - y2) + x2 ** 2 * (y3 - y1) + x1 ** 2 * (y2 - y3)) / d,
      c: (x2 * x3 * (x2 - x3) * y1 + x3 * x1 * (x3 - x1) * y2 + x1 * x2 * (x1 - x2) * y3) / d};
  }
  const memo = {};
  function perf(set) { // Reisegeschwindigkeit über Steigen, je Flächenbelastung
    const key = [set.type, set.wl, set.pf].join('|'); if (memo[key]) return memo[key];
    const p = shapeOf(set.type), k = Math.sqrt(set.wl / p.ref), sink = v => k * (p.a * (v / k) ** 2 + p.b * (v / k) + p.c), pen = .9 * ((set.wl / 42) ** .75 - 1), t = [];
    let ld = 0, vg = 0; for (let v = Math.ceil(60 * k); v < 200; v++) { const e = v / 3.6 / sink(v); if (e > ld) { ld = e; vg = v; } }
    for (let i = 0; i <= 80; i++) {
      const mc = i / 10 - pen; let best = 0;
      if (mc > .05) for (let v = Math.max(70, 2 * Math.ceil(30 * k)); v <= 260; v += 2) best = Math.max(best, v * mc / (mc + sink(v)));
      t.push(best * set.pf / 100);
    }
    return memo[key] = {ld, vg: Math.min(110, vg * 1.1), pen, net: x => x - pen, v: x => { const i = Math.min(79.99, Math.max(0, x * 10)), j = i | 0; return t[j] + (t[j + 1] - t[j]) * (i - j); }};
  }
  const usable = (cl, top, z, set) => cl != null && top != null && perf(set).net(cl) >= (set.minc ?? .5) && top - z >= set.band;
  // Tageswerte eines Modells am Platz
  function dayStats(m, d, nh, h0, set) {
    const P = perf(set), o = {km: 0, from: null, to: null, best: 0, top: 0, peak: null, ws: 0, gust: 0, rain: 0, cape: 0, hours: 0}, i0 = d * nh; let n = 0, wn = 0;
    for (let h = 0; h < nh; h++) {
      const i = i0 + h, cl = m.climb[i], hr = h0 + h; if (cl == null) continue; n++;
      const day = hr >= 9 && hr <= 19;
      if (day) { o.gust = Math.max(o.gust, m.gust?.[i] || 0); o.rain += m.rain?.[i] || 0; o.cape = Math.max(o.cape, m.cape?.[i] || 0); }
      if (hr >= 11 && hr <= 16) { o.ws += m.ws[i] || 0; wn++; }
      if (usable(cl, m.top[i], m.elev || 0, set)) {
        o.km += P.v(cl); o.hours++; if (o.from == null) o.from = hr; o.to = hr + 1;
        if (cl > o.best) { o.best = cl; o.peak = hr; } o.top = Math.max(o.top, m.top[i]);
      }
    }
    o.ws = wn ? o.ws / wn : 0; o.valid = n >= Math.min(nh, 10); return o;
  }
  const median = x => { x = [...x].sort((p, q) => p - q); const n = x.length; return n ? (n % 2 ? x[n >> 1] : (x[n / 2 - 1] + x[n / 2]) / 2) : 0; };
  // Eine Stimme je Modellfamilie: ICON-D2, ICON-EU und ICON sind nicht unabhängig
  function family(models) { const f = {}; for (const m of ['icon', 'icon_eu', 'icon_d2']) if (models[m]) f.ICON = m; for (const m of ['arome', 'ecmwf', 'gfs']) if (models[m]) f[m] = m; return Object.values(f); }
  // Mittlere Abweichung des Potenzials in km je Vorlauf (1 bis 5 Tage) und Einigkeit; geprüft an 91 alten Läufen von ECMWF und GFS, Flachland, Saison 2026
  const ERR = [[92, 117, 129], [92, 154, 165], [110, 147, 207], [113, 175, 212], [143, 169, 232]];
  function consensus(stats, lead) {
    const f = family(stats), s = f.map(k => stats[k]), kms = s.map(x => x.km), km = median(kms), fly = s.filter(x => x.hours);
    const spread = km > 0 ? (Math.max(...kms) - Math.min(...kms)) / km : (Math.max(0, ...kms) > 60 ? 9 : 0);
    let conf = s.length < 2 ? 'gering' : spread < .25 && s.length >= 3 ? 'hoch' : spread < .6 ? 'mittel' : 'gering';
    if (lead >= 5 && conf === 'hoch') conf = 'mittel'; if (lead >= 6) conf = 'gering';
    const err = lead >= 1 && lead <= 5 ? Math.round(ERR[lead - 1][spread < .25 ? 0 : spread < .6 ? 1 : 2] / 10) * 10 : null;
    const yes = fly.length * 2 > s.length, med = k => median(fly.map(x => x[k]));
    return {km: Math.round(km), min: Math.round(Math.min(...kms)), max: Math.round(Math.max(...kms)), n: s.length, conf, err, lead, fams: f, ok: yes, from: yes ? med('from') : null, to: yes ? med('to') : null, best: yes ? med('best') : 0, peak: yes ? Math.round(med('peak')) : null, top: yes ? med('top') : 0,
      ws: median(s.map(x => x.ws)), gust: Math.max(0, ...s.map(x => x.gust)), rain: median(s.map(x => x.rain)), cape: median(s.map(x => x.cape))};
  }
  const bytes = t => { const b = atob(t), o = new Uint8Array(b.length); for (let i = 0; i < o.length; i++) o[i] = b.charCodeAt(i); return o; };
  function unpack(F) { if (typeof F.climb === 'string') for (const k of ['climb', 'top', 'u', 'v']) F[k] = bytes(F[k]); return F; }
  // Gelände: 3-km-Zellen mit höchstem, mittlerem und tiefstem Punkt; Landeplätze im Umkreis
  function unpackTerrain(T, fields) {
    if (!T) return null; if (typeof T.hi === 'string') for (const k of ['hi', 'mid', 'lo']) T[k] = bytes(T[k]);
    if (fields) { T.land = fields.filter(a => a[4] > T.la0 && a[4] < T.la1 && a[5] > T.lo0 && a[5] < T.lo1).map(a => ({name: a[1], lat: a[4], lon: a[5], z: T.lo[cell(T, a[4], a[5])] * 20})); T.memo = {}; }
    return T;
  }
  const cell = (T, la, lo) => { const j = Math.floor((la - T.la0) / (T.la1 - T.la0) * T.n), i = Math.floor((lo - T.lo0) / (T.lo1 - T.lo0) * T.n); return j < 0 || i < 0 || j >= T.n || i >= T.n ? -1 : j * T.n + i; };
  function landing(T, c, la, lo, set) { // nötige Höhe, um in den Bergen einen Flugplatz zu erreichen
    const key = c + '|' + set.gl; let m = T.memo[key]; if (m) return m;
    const j = c / T.n | 0, i = c % T.n; let a = 255, b = 0;
    for (let y = Math.max(0, j - 2); y <= Math.min(T.n - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(T.n - 1, i + 2); x++) { a = Math.min(a, T.lo[y * T.n + x]); b = Math.max(b, T.hi[y * T.n + x]); }
    m = {z: 0, name: ''}; if ((b - a) * 20 >= 700) { m.z = 1e5; for (const q of T.land) { const dy = (q.lat - la) * 111.2, dx = (q.lon - lo) * 111.2 * Math.cos(la * R), h = q.z + 300 + Math.hypot(dx, dy) / set.gl * 1000; if (h < m.z) { m.z = h; m.name = q.name; } } }
    return T.memo[key] = m;
  }
  const gnd = {mid: 0, need: 0, why: '', name: ''};
  function ground(T, la, lo, ex, ey, set) { // Kurs darf bis 9 km seitlich ausweichen, um Pässe zu nutzen
    const c = cell(T, la, lo); if (c < 0) return null; let pass = 1e5;
    for (let o = -9; o <= 9; o += 3) { const k = cell(T, la + o * -ex / 111.2, lo + o * ey / 111.2 / Math.cos(la * R)); if (k >= 0) pass = Math.min(pass, T.hi[k] * 20 + 200); }
    const l = T.land ? landing(T, c, la, lo, set) : {z: 0}; gnd.mid = T.mid[c] * 20; gnd.need = Math.max(pass, l.z); gnd.why = l.z > pass ? 'kein Flugplatz im Gleitbereich' : 'Gelände höher als die Thermik'; gnd.name = l.name; return gnd;
  }
  // Feld: bilinear im Raum, linear in der Zeit
  const buf = [0, 0, 0, 0, 0];
  function at(F, d, t, lat, lon) {
    const n = F.n, y = (lat - F.lats[0]) / (F.lats[1] - F.lats[0]), x = (lon - F.lons[0]) / (F.lons[1] - F.lons[0]), h = t - F.h0;
    if (y < 0 || x < 0 || y > n - 1 || x > n - 1 || h < 0 || h > F.nh - 1) return null;
    const j = Math.min(n - 2, y | 0), i = Math.min(n - 2, x | 0), q = Math.min(F.nh - 2, h | 0), fy = y - j, fx = x - i, ft = h - q, A = [F.climb, F.top, F.u, F.v];
    let r0 = 0, r1 = 0, r2 = 0, r3 = 0, z = 0;
    for (let c = 0; c < 8; c++) {
      const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? ft : 1 - ft); if (!w) continue;
      const p = (j + (c >> 1 & 1)) * n + i + (c & 1), k = (d * F.nh + q + (c >> 2)) * n * n + p;
      if (F.climb[k] === 255) return null;
      r0 += w * F.climb[k]; r1 += w * F.top[k]; r2 += w * F.u[k]; r3 += w * F.v[k]; z += w * (F.zs[p] || 0);
    }
    buf[0] = r0 / 20; buf[1] = r1 * 20; buf[2] = r2 - 127; buf[3] = r3 - 127; buf[4] = z; return buf;
  }
  function dist(p, q) { const s = Math.sin((q[0] - p[0]) * R / 2) ** 2 + Math.cos(p[0] * R) * Math.cos(q[0] * R) * Math.sin((q[1] - p[1]) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); }
  const move = (p, brg, km) => [p[0] + km * Math.cos(brg * R) / 111.2, p[1] + km * Math.sin(brg * R) / 111.2 / Math.cos((p[0] + km * Math.cos(brg * R) / 222.4) * R)];
  // Flug entlang der Punkte mit Höhenbilanz: nutzbare Thermik trägt bis zur Obergrenze, sonst Gleiten mit 70 % der besten Gleitzahl
  function fly(F, d, pts, t0, set, full) {
    const P = perf(set), T = F.terrain; let t = t0, alt = null, done = 0, minC = 9, minAt = 0, gap = 1e5, gapAt = 0, gapWhy = ''; const log = [];
    const end = (why, name) => ({ok: false, km: done, t, minC, why, name, log});
    for (let l = 1; l < pts.length; l++) {
      const A = pts[l - 1], B = pts[l], D = dist(A, B), N = Math.max(1, Math.ceil(D / 8)), ds = D / N;
      const dy = (B[0] - A[0]), dx = (B[1] - A[1]) * Math.cos((A[0] + B[0]) / 2 * R), len = Math.hypot(dx, dy) || 1, ex = dx / len, ey = dy / len;
      for (let k = 0; k < N; k++) {
        const f = (k + .5) / N, la = A[0] + (B[0] - A[0]) * f, lo = A[1] + (B[1] - A[1]) * f, w = at(F, d, t, la, lo);
        if (!w) return end(t > F.h0 + F.nh - 1 ? 'Tagesende' : 'außerhalb der Daten');
        const g0 = T && ground(T, la, lo, ex, ey, set), z = g0 ? g0.mid : w[4], good = usable(w[0], w[1], z, set); let v;
        if (good) { v = P.v(w[0]); alt = w[1]; if (w[0] < minC) { minC = w[0]; minAt = done; } }
        else { if (alt == null) return end('keine Thermik am Start'); v = P.vg; alt -= ds / (P.ld * .7) * 1000; if (alt < z + 300) return end('Thermik reicht nicht'); }
        if (g0) { const m = alt - g0.need; if (m < 0) return end(g0.why); if (m < gap && g0.need > 800) { gap = m; gapAt = done; gapWhy = g0.why; } }
        const al = w[2] * ex + w[3] * ey, cr = w[2] * ey - w[3] * ex, g = al + Math.sqrt(Math.max(0, v * v - cr * cr));
        if (g < 15) return end('zu starker Gegenwind');
        t += ds / g; done += ds; if (set.free && t - t0 > set.maxh) return end('längste Flugzeit'); if (full) log.push([done, t, w[0], w[1], g0 ? T.hi[cell(T, la, lo)] * 20 : z, g0 ? g0.need : z + 300]);
      }
    }
    return {ok: true, km: done, t, dur: t - t0, v: done / (t - t0), minC, minAt, gap, gapAt, gapWhy, log};
  }
  function shape(home, s, km) {
    if (s.type === 'or') return [home, move(home, s.brg, km / 2), home];
    const A = move(home, s.brg, km / 3), B = move(home, s.brg + 60 * s.dir, km / 3); return [home, A, B, home];
  }
  function maxKm(F, d, home, s, set) { // größte schaffbare Strecke dieser Form über alle Abflugzeiten
    let best = null;
    for (let t0 = Math.max(9, F.h0); t0 <= 14; t0 += .5) {
      let lo = best ? best.km + 10 : 100, hi = 1300;
      if (!fly(F, d, shape(home, s, lo), t0, set).ok) { if (best || !fly(F, d, shape(home, s, lo = 40), t0, set).ok) continue; hi = 100; }
      while (hi - lo > 10) { const m = (lo + hi) / 2; fly(F, d, shape(home, s, m), t0, set).ok ? lo = m : hi = m; }
      best = {km: lo, t0};
    }
    if (best) { best.pts = shape(home, s, best.km); best.r = fly(F, d, best.pts, best.t0, set, true); best.s = s; }
    return best;
  }
  function freeFlight(Fs, d, home, set0) {
    const set = {...set0, free: true};
    const L = []; for (let b = 0; b < 360; b += 15) { L.push({type: 'or', brg: b}, {type: 'tri', brg: b, dir: 1}, {type: 'tri', brg: b, dir: -1}); }
    const out = L.map(s => maxKm(Fs[0], d, home, s, set)).filter(Boolean).sort((p, q) => q.km - p.km).slice(0, 24);
    for (const o of out) { o.alt = Fs[1] ? (maxKm(Fs[1], d, home, o.s, set)?.km || 0) : null; o.safe = o.alt == null ? o.km : Math.min(o.km, o.alt); }
    out.sort((p, q) => q.safe - p.safe); const pick = [], mid = o => (o.s.brg + (o.s.type === 'tri' ? 30 * o.s.dir : 0) + 360) % 360;
    for (const o of out) if (pick.length < 3 && pick.every(p => Math.abs((mid(o) - mid(p) + 540) % 360 - 180) >= 40 || p.s.type !== o.s.type && Math.abs(p.km - o.km) > 60)) pick.push(o);
    return pick;
  }
  function sweep(Fs, d, pts, set) {
    const o = []; for (let t0 = 9; t0 <= 16; t0 += .5) o.push({t0, r: Fs.map(F => fly(F, d, pts, t0, set, true))}); return o;
  }
  return {unpack, unpackTerrain, cell, perf, dayStats, consensus, family, at, dist, move, fly, freeFlight, sweep, median, usable};
})();
if (typeof module !== 'undefined') module.exports = Core;
