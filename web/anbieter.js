'use strict';
/* Thermikprognose des Anbieters (SkySight, TopMeteo, XCTherm), von Hand eingetragen: Beginn, Ende, Steigen und Arbeitshöhe für Tag und Ort.
   Liegt nur in diesem Browser und verfällt sieben Tage nach dem Flugtag. Kommt nie ins Flugbuch, in den Einstellungslink oder ins Repository. Läuft in Browser und Node. */
const Anbieter = (() => {
  const C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const NAMEN = ['SkySight', 'TopMeteo', 'XCTherm', 'anderer Anbieter'], TAGE = 7, KM = 30;
  const zahl = s => { const v = String(s ?? '').trim().replace(/\s/g, ''); return !v ? NaN : +(/^\d{1,2}\.\d{3}$/.test(v) ? v.replace('.', '') : v.replace(',', '.')); }; // 1.800 sind 1800 m, 1,8 und 1.8 sind 1,8
  const uhr = s => { const m = /^(\d{1,2})[:.]?(\d{2})?$/.exec(String(s ?? '').trim()); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? +m[1] + (m[2] || 0) / 60 : NaN; };
  function pruef(o) { // Eingaben aus dem Formular, wirft den Hinweis für den Nutzer
    const e = {quelle: NAMEN.includes(o.quelle) ? o.quelle : NAMEN[0]}; if (o.keine) return {...e, keine: 1};
    const aus = String(o.aus ?? '').trim(), wk = String(o.wind ?? '').trim();
    if (aus || wk) { const w = {aus: aus ? zahl(aus) : NaN, kmh: zahl(wk)}; if (w.kmh === 0) w.aus = 0; if (!(w.aus >= 0 && w.aus <= 360 && w.kmh >= 0 && w.kmh <= 120)) throw Error('Trage beim Wind Richtung in Grad (0 bis 360) und Stärke in km/h (bis 120) ein oder lass beides frei.'); e.wind = w; }
    e.von = uhr(o.von); e.bis = uhr(o.bis); e.steigen = zahl(o.steigen); e.top = zahl(o.top);
    if (!(e.von >= 5 && e.bis <= 22)) throw Error('Trage Beginn und Ende als Ortszeit zwischen 5 und 22 Uhr ein, zum Beispiel 10:30.');
    if (!(e.bis - e.von >= 1)) throw Error('Das Ende muss mindestens eine Stunde nach dem Beginn liegen.');
    if (!(e.steigen > 0 && e.steigen <= 10)) throw Error('Das Steigen muss zwischen 0,1 und 10 m/s liegen.');
    if (!(e.top >= 300 && e.top <= 8000)) throw Error('Die Arbeitshöhe muss zwischen 300 und 8.000 m über NN liegen.');
    return e;
  }
  const gilt = (e, jetzt) => e && typeof e.tag === 'string' && Number.isFinite(e.lat) && Number.isFinite(e.lon) && Number.isFinite(e.am) && NAMEN.includes(e.quelle) && (e.keine || [e.von, e.bis, e.steigen, e.top].every(Number.isFinite)) && jetzt - Math.max(e.am * 1000, Date.parse(e.tag)) < TAGE * 864e5;
  const finde = (L, tag, p) => L.filter(e => e.tag === tag).map(e => [C.dist([e.lat, e.lon], p), e]).filter(q => q[0] < KM).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
  /* Tageswerte: Thermik vom Anbieter, Wind, Regen und Einigkeit aus den Wettermodellen. min und max bleiben die Spanne der eigenen Rechnung und dienen nur dem Modellvergleich */
  function tag(roh, e, set, elev) {
    const P = C.perf(set), ok = !e.keine && C.usable(e.steigen, e.top, elev, set), leer = {ok: false, km: 0, from: null, to: null, best: 0, top: 0, peak: null};
    // Sehen alle Modelle weit weniger oder weit mehr als der Anbieter, stützt ihre Einigkeit die Prognose nicht. Schwelle gesetzt, nicht an Flügen geprüft
    const km = ok ? P.v(e.steigen) * (e.bis - e.von) : 0, abw = !roh.n ? 0 : km >= 250 && roh.max < km / 2 ? -1 : km < 250 && roh.min >= 500 ? 1 : 0;
    return {...roh, err: null, anb: e, abw, ...(e.wind ? {ws: e.wind.kmh} : {}), conf: abw ? 'gering' : roh.conf, ...(ok ? {ok, km: Math.round(km), from: e.von, to: e.bis, best: e.steigen, top: e.top, peak: null} : leer)};
  }
  const ohne = roh => ({...roh, fehlt: true, err: null, ok: false, km: 0, from: null, to: null, best: 0, top: 0, peak: null});
  /* Wetterfeld mit der Thermik des Anbieters, überall gleich. Der Wind bleibt vom Modell. Steigen baut sich in der ersten Stunde auf und in der letzten ab: 0 zur letzten vollen Stunde bis zum Beginn und zur ersten ab dem Ende.
     Fehlende Daten (255) bleiben fehlend, die Ausgangsfelder werden nie verändert */
  function felder(Fs, e) {
    return Fs.map(F => {
      const z = F.n * F.n, climb = new Uint8Array(F.climb.length), top = new Uint8Array(F.top.length).fill(e.keine ? 0 : 200), s = e.keine ? 0 : Math.min(254, Math.round(e.steigen * 20)), a = Math.floor(e.von), b = Math.ceil(e.bis);
      for (let i = 0; i < climb.length; i++) { const t = F.h0 + Math.floor(i / z) % F.nh; climb[i] = F.climb[i] === 255 ? 255 : t > a && t < b ? s : 0; }
      return {...F, climb, top, tope: e.keine ? 20 : e.top / 200};
    });
  }
  /* Tag ohne Modelldaten: keine Einigkeit, Regen und Wind unbekannt (null) */
  const leer = lead => ({n: 0, fams: [], conf: 'gering', err: null, lead, min: 0, max: 0, ok: false, km: 0, from: null, to: null, best: 0, top: 0, peak: null, ws: null, gust: null, rain: null, cape: null});
  /* Ein Feld nur aus dem Eintrag, F gibt Raster und Höhen vor: überall gleicher Wind von Hand oder windstill. Ohne Eintrag leer, es trägt dann nur die Karte */
  function hand(F, day, e) {
    const z = F.n * F.n * F.nh, w = e?.wind, r = w ? w.aus * Math.PI / 180 : 0, G = {...F, model: 'hand', init: null, days: [day], climb: new Uint8Array(z), top: new Uint8Array(z), u: new Uint8Array(z).fill(Math.round(127 - (w ? w.kmh * Math.sin(r) : 0))), v: new Uint8Array(z).fill(Math.round(127 - (w ? w.kmh * Math.cos(r) : 0)))};
    delete G.wind; return felder([G], e || {keine: 1})[0];
  }
  return {leer, hand, NAMEN, TAGE, pruef, gilt, finde, tag, ohne, felder};
})();
if (typeof module !== 'undefined') module.exports = Anbieter;
