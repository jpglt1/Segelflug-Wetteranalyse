'use strict';
/* Bodenbedeckung (ESA WorldCover) und Bodenfeuchte (DWD, nur Deutschland) als Hinweis zur Strecke. Nichts davon geht in Steigen, Schnitt oder Abflugzeit ein. */
const Boden = (() => {
  let W = null; const F = {}, lade = {}; // Bewuchs, Bodenfeuchte je Tag
  const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hol = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
  // Rückblickstage liegen als eigene Datei bei, sonst zählt die zuletzt geholte
  async function laden(tag, rueck) { // ohne Tag nur der Bewuchs
    const k = rueck ? tag : 'neu'; if (lade[k]) return lade[k];
    return lade[k] = (async () => {
      if (!W) try { const j = await hol('bewuchs.json'); W = {g: j.gitter, wald: bin(j.wald), nass: bin(j.nass), quelle: j.quelle}; } catch {}
      if (tag) try { const j = await hol(rueck ? `boden-${tag}.json` : 'daten/boden.json'); F[k] = {g: j.gitter, nfk: bin(j.nfk), tag: j.tag, quelle: j.quelle}; } catch {}
    })();
  }
  const feuchte = (tag, rueck) => { const f = F[rueck ? tag : 'neu']; if (!f) return null; const alt = (Date.parse(tag) - Date.parse(f.tag)) / 864e5; return alt >= 0 && alt <= 7 ? {...f, alt} : null; };
  const wert = (g, a, la, lo) => { const j = Math.floor((la - g[0]) / g[1]), i = Math.floor((lo - g[3]) / g[4]); if (j < 0 || i < 0 || j >= g[2] || i >= g[5]) return null; const v = a[j * g[5] + i]; return v === 255 ? null : v; };
  const mit = L => L.length ? L.reduce((s, v) => s + v, 0) / L.length : null;
  /* Je Schenkel alle 2 km ein Wert, dazu lange Stücke über Wasser und Feuchtgebieten ab 25 % der Zelle */
  /* versatz(km) gibt [Breite, Länge] in Grad: Die Quelle liegt luvseitig vom Aufwind, bei halbem Weg nach oben 0,8 mal Wind mal Höhe über Grund durch 2 m/s */
  function schenkel(pts, f, versatz = () => [0, 0]) {
    const o = []; let km0 = 0;
    for (let l = 1; l < pts.length; l++) {
      const p = pts[l - 1], q = pts[l], D = Core.dist(p, q), n = Math.max(1, Math.round(D / 2)), w = [], s = [], b = [], nass = []; let c = null;
      for (let k = 0; k < n; k++) {
        const t = (k + .5) / n, u = versatz(km0 + D * t), la = p[0] + (q[0] - p[0]) * t + u[0], lo = p[1] + (q[1] - p[1]) * t + u[1], a = W && wert(W.g, W.wald, la, lo), v = W && wert(W.g, W.nass, la, lo), x = f && wert(f.g, f.nfk, la, lo);
        if (a != null) w.push(a); if (x != null) b.push(x);
        if (v != null) { s.push(v); if (v >= 25) { if (!c) nass.push(c = {a: km0 + D * k / n, p: []}); c.b = km0 + D * (k + 1) / n; c.p.push([la, lo]); } else c = null; }
      }
      o.push({km: D, wald: mit(w), nass: mit(s), nfk: b.length >= n * .3 ? mit(b) : null, teil: b.length / n, seen: nass.filter(z => z.b - z.a >= 4)}); km0 += D;
    }
    return o;
  }
  const stufe = v => v < 30 ? 'sehr trocken' : v < 50 ? 'trocken' : v < 80 ? 'mittel' : v < 100 ? 'feucht' : 'nass';
  const bilder = {};
  /* Kartenebene als Bild in Gitterauflösung */
  function bild(art, f) {
    const k = art + (f?.tag || ''); if (bilder[k]) return bilder[k]; const Q = art === 'boden' ? f : W; if (!Q) return null; const [la0, dla, nla, lo0, dlo, nlo] = Q.g, c = document.createElement('canvas'); c.width = nlo; c.height = nla; const x = c.getContext('2d'), I = x.createImageData(nlo, nla);
    for (let j = 0; j < nla; j++) for (let i = 0; i < nlo; i++) {
      const q = j * nlo + i, z = ((nla - 1 - j) * nlo + i) * 4; let r = null;
      if (art === 'boden') { const v = Q.nfk[q]; if (v !== 255) { const t = Math.max(-1, Math.min(1, (v - 65) / 45)); r = t < 0 ? [176, 106, 30, -t * 210] : [22, 98, 190, t * 210]; } }
      else if (Q.wald[q] !== 255) r = Q.nass[q] >= 15 ? [22, 98, 190, 70 + Math.min(100, Q.nass[q]) * 1.6] : [32, 122, 62, Q.wald[q] * 2];
      if (r) { I.data[z] = r[0]; I.data[z + 1] = r[1]; I.data[z + 2] = r[2]; I.data[z + 3] = r[3]; }
    }
    x.putImageData(I, 0, 0); return bilder[k] = {url: c.toDataURL(), la0, la1: la0 + dla * nla, lo0, lo1: lo0 + dlo * nlo};
  }
  return {laden, feuchte, schenkel, stufe, bild, get da() { return !!W; }, get quelle() { return W?.quelle || ''; }};
})();
