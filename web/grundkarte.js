'use strict';
/* Orientierungskarte: Straßen, Gewässer, Grenzen und Orte aus karte-<gebiet>.json (siehe daten/karte.py), dazu Flugplätze. Beschriftung je Zoomstufe ohne Überlappung. */
const Grund = (() => {
  const D = {}, warte = {};
  const lade = g => warte[g] ||= fetch(`karte-${g}.json`).then(r => r.ok ? r.json() : null).catch(() => null).then(d => { if (d) d.gebiet = g; return D[g] = d; });
  const farbe = {see: 'light-dark(#9cc7e6,#1c4f7c)', fluss: 'light-dark(#1f6fae,#79b8ea)', strasse: 'light-dark(#7d4a00,#e9c17a)', grenze: 'light-dark(#3a3f47,#e6ebf0)'};
  function pfad(L, B, X, Y, zu) { // Linien im Ausschnitt B zu einem Pfad, Punkte näher als 0,4 Einheiten fallen weg
    let s = ''; for (const q of L) {
      let x = q[1], y = q[2], a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 3, u = x, v = y; ; i += 2) { a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); if (i >= q.length) break; u += q[i]; v += q[i + 1]; }
      if (b < B.lo0 * 1000 || a > B.lo1 * 1000 || d < B.la0 * 1000 || c > B.la1 * 1000) continue;
      let px = X(x / 1000), py = Y(y / 1000); s += `M${px.toFixed(1)} ${py.toFixed(1)}`;
      for (let i = 3; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; const nx = X(x / 1000), ny = Y(y / 1000); if (Math.abs(nx - px) + Math.abs(ny - py) > .4 || i >= q.length - 2) { s += `L${nx.toFixed(1)} ${ny.toFixed(1)}`; px = nx; py = ny; } }
      if (zu) s += 'Z';
    } return s;
  }
  function linien(g, B, X, Y) {
    const K = D[g]; if (!K) return ''; const kl = (L, k) => L.filter(q => q[0] === k), p = (d, f, w, x = '') => d && `<path d="${d}" fill="none" stroke="${f}" data-w="${w}" stroke-linejoin="round" ${x}/>`, off = g === 'europa' ? '' : null; // off: im dünn erschlossenen Gebiet immer alles zeigen
    const see = pfad(K.seen, B, X, Y, true);
    return `<g pointer-events="none">${see && `<path d="${see}" fill="${farbe.see}" stroke="${farbe.fluss}" data-w=".6"/>`}` + p(pfad(K.kueste, B, X, Y), farbe.fluss, 1.4) + p(pfad(kl(K.fluesse, 0), B, X, Y), farbe.fluss, 1.8) + p(pfad(kl(K.fluesse, 1), B, X, Y), farbe.fluss, 1.1, off === null ? '' : 'data-ab=".8"')
      + p(pfad(kl(K.strassen, 2), B, X, Y), farbe.strasse, .9, `opacity=".75" ${off === null ? '' : 'data-ab=".6"'}`) + p(pfad(kl(K.strassen, 1), B, X, Y), farbe.strasse, 1, 'opacity=".6"') + p(pfad(kl(K.strassen, 0), B, X, Y), farbe.strasse, 1.6, 'opacity=".8"')
      + p(pfad(kl(K.grenzen, 1), B, X, Y), farbe.grenze, .8, 'data-dash="2 4" opacity=".6"') + p(pfad(kl(K.grenzen, 0), B, X, Y), farbe.grenze, 1.8, 'data-dash="9 4 2 4" opacity=".85"') + '</g>';
  }
  const kurz = n => n.replace(/ (Airfield|Airport|Glider Field|Glider Airport|Gliding Center|Air Base|Airstrip|Landing Site|Sta Airport)$/i, '').replace(/^\(\*\)/, '');
  function kandidaten(g, B, air) { // Orte und Flugplätze im Kartenfeld, wichtigste zuerst
    const K = D[g], o = []; for (const [n, la, lo, p] of K?.orte || []) if (la > B.la0 * 1000 && la < B.la1 * 1000 && lo > B.lo0 * 1000 && lo < B.lo1 * 1000) o.push({n, la: la / 1000, lo: lo / 1000, p, w: p});
    for (const a of air || []) if (/\p{L}{2}/u.test(a[1]) && a[4] > B.la0 && a[4] < B.la1 && a[5] > B.lo0 && a[5] < B.lo1) o.push({n: kurz(a[1]), c: a[0], la: a[4], lo: a[5], f: true, w: a[0] ? 6000 : 700});
    return o.sort((a, b) => b.w - a.w);
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  function schrift(v, g, breite) { // Beschriftung des sichtbaren Ausschnitts; g: Karteneinheiten je Schrifteinheit
    const km = v.kx * v.k, dicht = v.gebiet === 'europa', min = !dicht ? 0 : km > 450 ? 30000 : km > 300 ? 12000 : km > 170 ? 4000 : km > 90 ? 1500 : 0, B = [...(v.frei || []).map(q => [q[0] + q[2] * g, q[1] + q[3] * g, q[0] + q[4] * g, q[1] + q[5] * g])];
    const max = breite < 480 ? 26 : 60, x1 = v.x + v.W * v.k, y1 = v.y + v.H * v.k; let s = '', n = 0;
    for (const o of v.kand || []) {
      if (n >= max) break; if (o.f ? km > (dicht ? o.c ? 330 : 110 : o.c ? 700 : 330) : o.w < min) continue;
      const x = (o.lo - v.geo.lo0) / (v.geo.lo1 - v.geo.lo0) * v.W, y = (1 - (o.la - v.geo.la0) / (v.geo.la1 - v.geo.la0)) * v.H; if (x < v.x + 5 * g || y < v.y + 12 * g || x > x1 - 5 * g || y > y1 - 8 * g) continue;
      const t = o.f && o.c && km < 200 ? `${o.n} (${o.c})` : o.n, fs = o.f ? 12.5 : o.p > 2e5 ? 17 : o.p > 5e4 ? 15 : 13, w = t.length * fs * .5 + 12, li = x + w * g > x1, b = [x - (li ? w : 5) * g, y - fs * .75 * g, x + (li ? 5 : w) * g, y + fs * .55 * g];
      if (li && b[0] < v.x || B.some(q => b[0] < q[2] + 5 * g && b[2] > q[0] - 5 * g && b[1] < q[3] + 3 * g && b[3] > q[1] - 3 * g)) continue; B.push(b); n++;
      s += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${g})">${o.f ? '<path d="M-4.5 0H4.5M0 -4.5V4.5" stroke="var(--bg)" stroke-width="4"/><path d="M-4.5 0H4.5M0 -4.5V4.5" stroke="var(--ink)" stroke-width="1.8"/>' : `<circle r="${o.p > 5e4 ? 3 : 2.2}" fill="var(--ink)" stroke="var(--bg)" stroke-width="1"/>`}<text x="${li ? -7 : 7}" y="${(fs * .34).toFixed(1)}" text-anchor="${li ? 'end' : 'start'}" style="fill:var(--ink);font-size:${fs}px;${o.p > 5e4 ? 'font-weight:600' : o.f ? 'font-style:italic' : ''}">${esc(t)}</text></g>`;
    }
    return s;
  }
  return {lade, linien, kandidaten, schrift, kurz, daten: g => D[g]};
})();
