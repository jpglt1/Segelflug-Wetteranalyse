'use strict';
{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const tempoB = (D, day) => WB.alt ? 0 : Core.mtnV(D.terrain, D.point.lat, D.point.lon, day, S.set); // Monatswert am Platz, nie am Wettbewerbstag
const HOME = {id: 'edld', name: 'Dinslaken/Schwarze Heide (EDLD)', lat: 51.616, lon: 6.861};
const NAMES = {icon_d2: 'ICON-D2', icon_eu: 'ICON-EU', icon: 'ICON', arome: 'AROME', ecmwf: 'ECMWF', gfs: 'GFS'};
const COL = {icon_d2: 'light-dark(#0f68b8,#6db6f5)', icon_eu: 'light-dark(#5b9bd0,#4a8cc4)', icon: 'light-dark(#8a97a3,#8296a8)', arome: 'light-dark(#7a3fa0,#c79be4)', ecmwf: 'light-dark(#0b7a63,#4fcdb1)', gfs: 'light-dark(#a86a00,#e8b04c)'};
const RC = ['light-dark(#d93a16,#ff7a55)', 'light-dark(#7a3fa0,#d3a9ee)', 'light-dark(#12202e,#fff)'];
let S = {place: HOME, places: [HOME], day: null, ph: null, live: true, demo: 0, mode: 'free', hour: 14, task: [], own: {}, off: [], set: {type: 'Ventus 3 / 3M (18 m)', wl: 48, pf: 100, minc: .5, band: 600, gl: 30, maxh: 8.5, air: 2, xpdr: 1, lw: 'A', res: 60, mtn: 1}, igc: []};
const STD = S.set.type;
const SET = [['wl', 'Flächenbelastung', 36, 55, 1, ' kg/m²'], ['pf', 'Leistungsfaktor', 70, 130, 5, ' %'], ['minc', 'Mindeststeigen', .3, 2, .1, ' m/s'], ['band', 'Mindesthöhe über Grund', 400, 1500, 50, ' m'], ['gl', 'Gleitzahl zum Flugplatz (Berge)', 10, 45, 1, ''], ['maxh', 'Längste Flugzeit im freien Flug', 4, 12, .5, ' h']];
// Reserve vor dem Thermikende in Minuten: gilt für Strecke, Abflugfenster, Plan und alle Texte dazu
const RES = [[0, 'keine', '', ''], [30, '30 Min.', '30 Minuten', '30 Minuten'], [60, '1 Std.', 'eine Stunde', 'einer Stunde'], [90, '1½ Std.', 'anderthalb Stunden', 'anderthalb Stunden'], [120, '2 Std.', 'zwei Stunden', 'zwei Stunden']];
const fen = c => Briefing.fenster(c, S.set.res / 60), resA = () => RES.find(r => r[0] === S.set.res)[2], mitR = () => S.set.res ? `mit ${RES.find(r => r[0] === S.set.res)[3]} Reserve` : 'bis zum Thermikende';
const OWN = ['wl', 'pf', 'gl']; // je Flugzeugtyp gemerkt
// Gespeichertes und Werte aus einem Einstellungslink werden geprüft, bevor sie übernommen werden
const okP = p => p && typeof p.name === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, lim = (k, v) => { const q = SET.find(x => x[0] === k); return q && Number.isFinite(v) ? Math.min(k === 'wl' ? 70 : q[3], Math.max(k === 'wl' ? 20 : q[2], v)) : undefined; };
function adopt(o) {
  if (!o || typeof o !== 'object') return; const nums = x => Object.fromEntries(Object.entries(x || {}).map(([k, v]) => [k, lim(k, v)]).filter(e => e[1] !== undefined));
  if (okP(o.place)) S.place = o.place; if (Array.isArray(o.places)) S.places = o.places.filter(okP).slice(0, 60); if (Array.isArray(o.task)) S.task = o.task.filter(okP).slice(0, 30);
  if (o.mode === 'comp' || o.mode === 'free') S.mode = o.mode; if (o.set) { S.set = {...S.set, ...nums(o.set)}; if (Object.hasOwn(GLIDERS, o.set.type)) S.set.type = o.set.type; if ([0, 1, 2].includes(o.set.air)) S.set.air = o.set.air; for (const k of ['xpdr', 'mtn']) if ([0, 1].includes(o.set[k])) S.set[k] = o.set[k]; if (RES.some(r => r[0] === o.set.res)) S.set.res = o.set.res; if (['', 'A', 'AB'].includes(o.set.lw)) S.set.lw = o.set.lw; }
  if (o.own) S.own = Object.fromEntries(Object.entries(o.own).filter(([k]) => Object.hasOwn(GLIDERS, k)).map(([k, v]) => [k, nums(v)])); if (Array.isArray(o.igc)) S.igc = o.igc.filter(f => f && typeof f.date === 'string'); if (Array.isArray(o.off)) { S.off = Object.keys(NAMES).filter(m => o.off.includes(m)); if (S.off.length === 6) S.off = []; } if (o.hour >= 8 && o.hour <= 20) S.hour = +o.hour;
  if (!S.places.some(p => pid(p) === pid(S.place))) S.places.unshift(S.place);
}
const WB = {alt: null, L: [], A: [], T: null}; // Wettbewerbstag; alt: Platz und Ansicht davor, sie bleiben unverändert gespeichert
const save = () => { try { localStorage.sfw = JSON.stringify({place: (WB.alt || S).place, places: S.places, task: S.task, mode: (WB.alt || S).mode, set: S.set, own: S.own, off: S.off, igc: S.igc, hour: S.hour}); } catch {} };
const DEMOS = [{f: 'demo.json', n: 'Rückblick Dinslaken', von: '2026-07-11', bis: '2026-07-15', lat: 51.616, lon: 6.861}, {f: 'demo-alpen.json', n: 'Rückblick Alpen', von: '2026-07-17', bis: '2026-07-21', lat: 44.455, lon: 6.038},
  // vergangene Wettbewerbstage aus dem Prognosestand vom Morgen (daten/rueckblick.py), im Tab Wettbewerbstag und in der Rückschau auf einen eigenen Flug
  ...['2026-04-27', '2026-05-02'].map(tag => ({f: `rueckblick-klix-${tag}.json`, n: 'Klix', tag, lat: 51.274, lon: 14.506}))];
let fbSicht = null, demos = {}, air = null, cur = null, routes = [], cupPts = [], seq = 0;
const cache = {}, f0 = x => Math.round(x).toLocaleString('de-DE'), f1 = x => x.toFixed(1).replace('.', ',');
const hm = t => { let m = Math.round(t * 60); return `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`; };
const dObj = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayN = (s, w = 'short') => dObj(s).toLocaleDateString('de-DE', {weekday: w}), dayD = s => dObj(s).toLocaleDateString('de-DE', {day: 'numeric', month: 'numeric'});
const pid = p => (p.id || `p${p.lat.toFixed(3)}_${p.lon.toFixed(3)}`).toLowerCase().replace(/[^a-z0-9_-]/g, '-');
const airReady = fetch('airports.json').then(r => r.json()).then(a => { air = a; }).catch(() => {}), luftReady = Luft.load();
async function prep(D) { // Flugplätze ins Gelände eintragen, gepackte Felder auspacken
  await airReady; await luftReady; await Grund.lade(D.point.gebiet || 'europa'); const T = D.terrain ? Core.unpackTerrain({...D.terrain}, air?.filter(a => a[0])) : null;
  D.fields = D.fields.map(F => Object.assign(Core.unpack({...F}), {terrain: T})); D.terrain = T; return D;
}
try { adopt(JSON.parse(localStorage.sfw || '{}')); } catch {}
const LINK = '#e='; let linked = false; // Einstellungen per Link von einem anderen Gerät
if (location.hash.startsWith(LINK)) { try { adopt(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(3).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))); linked = true; save(); } catch {} history.replaceState(null, '', location.pathname); }
async function dataFor(p) { const id = pid(p); if (cache[id]) return cache[id]; const D = await Daten.load(p); return D && (cache[id] = await prep(D)); }
async function load() {
  const my = ++seq; save(); $('place').textContent = `${S.place.name} ändern`; const nam = Daten.gebiet(S.place).id === 'namibia'; $('bLive').setAttribute('aria-pressed', S.live && !nam); $('bNam').setAttribute('aria-pressed', S.live && nam); for (const [i, b] of [$('bDemo'), $('bDemo2')].entries()) b.setAttribute('aria-pressed', !S.live && S.demo === i);
  let D = null, err = null;
  try { if (S.live) D = await dataFor(S.place); else { const q = DEMOS[S.demo] || DEMOS[0]; D = demos[q.f] ||= await prep(await (await fetch(q.f)).json()); } } catch (e) { err = e; }
  await Boden.laden(S.live ? 'neu' : DEMOS[S.demo]?.tag, !S.live);
  if (my !== seq) return; cur = D; models(D); $('mehr').hidden = $('brief').hidden = $('secGeb').hidden = true;
  phases(); if (!D) {
    $('days').innerHTML = ''; $('secDay').hidden = true; routes = [];
    if (err) { $('band').setAttribute('hidden', ''); $('verdict').textContent = 'Keine aktuellen Wetterdaten vorhanden'; $('lead').innerHTML = `${Daten.gebiet(S.place).id === 'namibia' ? 'Für Namibia rechnet ./start.command --neu --gebiet namibia aktuelle Daten. ' : ''}Karte und Strecken erscheinen erst mit Wetterdaten. Zum Ansehen gibt es zwei Rückblicke mit echten Daten aus dem Juli 2026.<br><br><button id="leer1">Rückblick Dinslaken öffnen</button> <button id="leer2">Rückblick Alpen öffnen</button>`; $('leer1').onclick = () => $('bDemo').click(); $('leer2').onclick = () => $('bDemo2').click(); }
    else { $('band').setAttribute('hidden', ''); $('verdict').textContent = `${S.place.name} liegt außerhalb des Gebiets`; $('lead').textContent = 'Gerechnet wird von 39° bis 57° Nord und von 7° West bis 22° Ost, also von Mittelspanien bis Dänemark und Westungarn, dazu als Testgebiet Namibia.'; }
    return renderRoutes();
  }
  const today = new Date().toLocaleDateString('sv-SE'); const P = D.point;
  // Strecken gibt es nur für ICON und ECMWF; sind beide abgewählt, werden trotzdem beide gerechnet
  D.all ||= D.fields; D.fields = D.all.filter(F => on(F.model, P.models)); D.forced = !D.fields.length; if (D.forced) D.fields = D.all; stand();
  D.list = P.days.map((day, d) => { const st = {}; for (const m in P.models) { if (S.off.includes(m)) continue; const x = Core.dayStats(P.models[m], d, P.nh, P.h0, S.set, tempoB(D, day)); if (x.valid) st[m] = x; } return {day, d, st, c: Object.keys(st).length ? Core.consensus(st, S.live ? Math.max(0, Math.round((dObj(day) - dObj(today)) / 864e5)) : 0) : null}; }).filter(x => x.c && (!S.live || x.day >= today));
  for (const x of D.list) if (x.c.n < 2 || fern() || tempoB(D, x.day)) x.c.err = null; // die geprüften Abweichungen gelten nur für Deutschland, nicht für ein einzelnes Modell und nicht für den Monatswert
  // Fern gibt es nur drei weltweite Modelle, ECMWF hängt beim Steigen an ICON: höchstens mittlere Einigkeit
  if (fern()) for (const x of D.list) if (x.c.conf === 'hoch') x.c.conf = 'mittel';
  if (!D.list.length && S.off.length && Object.keys(P.models).some(m => S.off.includes(m))) { $('days').innerHTML = ''; $('secDay').hidden = $('mehr').hidden = true; cur = null; $('band').setAttribute('hidden', ''); $('verdict').textContent = 'Die gewählten Modelle liefern hier keine Daten'; $('lead').textContent = 'ICON-D2 und AROME decken nur einen Teil Europas ab. Wähle oben weitere Modelle dazu.'; return renderRoutes(); }
  if (!D.list.length) { $('days').innerHTML = ''; $('secDay').hidden = $('mehr').hidden = true; cur = null; $('band').setAttribute('hidden', ''); $('verdict').textContent = 'Die gespeicherte Prognose ist abgelaufen'; $('lead').textContent = 'Aktuelle Daten rechnet ./start.command --neu im Terminal.'; return renderRoutes(); }
  const best = Briefing.rang(D.list).find(x => Briefing.guete(x.c) !== 'schwach'); D.best = best;
  if (!D.list.some(x => x.day === S.day)) S.day = (best || D.list[0]).day;
  render();
}
/* Plan vom Vorabend: je Platz und Tag einer, nur in diesem Browser gespeichert */
let frei = {}; try { frei = JSON.parse(localStorage.sfwFrei || '{}') || {}; } catch {} // freigehaltene Tage
let plaene = {}; try { plaene = JSON.parse(localStorage.sfwPlan || '{}') || {}; } catch {}
const planKey = () => `${S.live ? pid(S.place) : 'rueckblick' + S.demo}|${S.day}`, plan_ = () => { const q = plaene[planKey()]; return q && Array.isArray(q.pts) && q.pts.length > 1 && q.pts.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1])) && q.v ? q : null; };
const planSave = () => { const K = Object.keys(plaene); if (K.length > 60) for (const k of K.sort((a, b) => plaene[a].am - plaene[b].am).slice(0, K.length - 60)) delete plaene[k]; try { localStorage.sfwPlan = JSON.stringify(plaene); return true; } catch { return false; } };
const planSig = () => JSON.stringify([{...S.set, res: S.set.res === 60 ? undefined : S.set.res, mtn: S.set.mtn ? undefined : 0}, S.off]); // Vorgaben, die an alten Plänen nichts ändern, bleiben draußen
const ohneM = () => ({...S.set, mtn: 0}); // eigene Aufgaben und Wettbewerbe rechnen immer mit der Thermik
function planWerte(pts, eigen) { // Kennwerte des Tages und der Strecke nach der geladenen Prognose
  const c = dayX().c, f = fen(c), d = fieldDay(), sw = d < 0 ? [] : Core.sweep(cur.fields, d, pts, eigen ? ohneM() : S.set);
  const b = schnell(sw, f); return {v: {km: c.km, kmh: b ? Math.min(...b.r.map(r => r.v)) : null, von: c.ok ? c.from : null, bis: c.ok ? c.to : null, top: c.top || 0, ws: c.ws || 0, rain: c.rain || 0, geht: sw.some(x => x.r.every(r => r.ok)), abf: f ? Briefing.abflug(sw, f.bis) : null}, sw, f};
}
function planStand() { // Zustand der Ansicht am Flugtag
  const q = plan_(); if (!q || fieldDay() < 0) return null; const key = planKey() + planSig() + q.am; if (cur.plan?.key === key) return cur.plan;
  const n = planWerte(q.pts, q.eigen); return cur.plan = {key, q, ...n, b: schnell(n.sw, n.f), art: !S.live ? 'rueck' : cur.point.generated <= q.gen ? 'gleich' : 'neu', u: Briefing.urteil(q.v, n.v), anders: q.sig !== planSig()};
}
const schnell = (sw, f) => { const sc = x => Math.min(...x.r.map(r => r.v)), ok = sw.filter(x => x.r.every(r => r.ok && (!f || r.t <= f.bis))); return ok.sort((a, b) => sc(b) - sc(a))[0]; }; // schnellster Abflug mit Reserve
const planB = (i, t, pri) => `<span><button data-plan="${i}"${pri ? ' class="pri"' : ''}>${t}</button> <span class="sm" data-planmsg role="status"></span></span>`;
const uhrT = s => new Date(s * 1000).toLocaleString('de-DE', {weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'}) + ' Uhr';
// Zeitpunkt: gewählt oder aus dem Abstand zum gewählten Tag
const ph = () => S.ph || (S.live && cur && dayX() ? Briefing.phase(dayX().c.lead) : 'p3');
const BW = {id: 'fybj', name: 'Bitterwasser (FYBJ)', lat: -23.875, lon: 17.9911};
function phases() { luftV(); $('resB').innerHTML = RES.map(r => `<button data-res="${r[0]}" aria-pressed="${r[0] === S.set.res}">${r[1]}</button>`).join(''); $('fern').hidden = !S.live || !fern() || !cur; const p = ph(); document.body.dataset.phase = p; $('nBr').setAttribute('aria-pressed', p !== 'wb'); $('nWb').setAttribute('aria-pressed', p === 'wb'); $('phases').innerHTML = Briefing.PH.map(([k, n]) => `<button data-ph="${k}" aria-pressed="${k === p}">${n}</button>`).join(''); }
// Die drei ICON-Varianten teilen sich ein Streckenfeld
const on = (m, have) => /^icon/.test(m) ? ['icon', 'icon_eu', 'icon_d2'].some(k => have[k] && !S.off.includes(k)) : !S.off.includes(m);
/* Stand: wann gerechnet wurde und wie alt die Modellläufe dahinter sind. Läuft jede Minute mit, damit eine offene Seite nicht frisch aussieht.
   Ab 12 Stunden gibt es von jedem Modell einen neueren Lauf, ab 36 Stunden fällt die App am Vorabend und am Flugtag kein Urteil mehr */
let MD = null; const alter = h => h < 48 ? `${Math.floor(h)} Std.` : `${Math.floor(h / 24)} Tage`;
const vorT = h => h < 1 / 60 ? 'gerade eben' : h < 1 ? `vor ${Math.max(1, Math.floor(h * 60))} Min.` : h < 48 ? `vor ${Math.floor(h)} Std.` : `vor ${Math.floor(h / 24)} Tagen`;
function stand() {
  const el = $('stand'); el.hidden = !MD; if (!MD) return; const P = MD.point, jetzt = Date.now() / 1000;
  if (!S.live) { el.dataset.alt = ''; $('standT').innerHTML = '<b>Rückblick:</b> ' + (DEMOS[S.demo]?.tag ? 'gerechnet mit dem Prognosestand vom Morgen des Flugtags (Läufe von 00 UTC).' : 'archivierte Kurzfristprognose, keine aktuelle Rechnung.'); }
  else {
    const h = Math.max(0, (jetzt - P.generated) / 3600), d = new Date(P.generated * 1000), tg = Math.round((dObj(new Date().toLocaleDateString('sv-SE')) - dObj(d.toLocaleDateString('sv-SE'))) / 864e5), uhr = d.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'}), J = Object.entries(P.models).filter(([m, v]) => v.init && !S.off.includes(m)).map(e => (jetzt - e[1].init) / 3600);
    el.dataset.alt = h >= 36 ? 'alt' : h >= 12 ? 'aelter' : '';
    $('standT').innerHTML = `<b>Zuletzt gerechnet ${tg === 0 ? 'heute' : tg === 1 ? 'gestern' : d.toLocaleDateString('de-DE', {weekday: 'short', day: 'numeric', month: 'numeric'})}, ${uhr} Uhr</b> (${vorT(h)}). <b>Modelldaten ${J.length ? `${(a => a[0] === a[1] ? a[0] : a.every(q => /Std/.test(q)) ? `${parseInt(a[0])} bis ${a[1]}` : a.join(' bis '))([alter(Math.min(...J)), alter(Math.max(...J))])} alt` : 'ohne Zeitangabe'}</b>.${h >= 12 ? ` ${h >= 36 ? 'Die Prognose ist veraltet.' : 'Inzwischen gibt es neuere Modellläufe.'} Neu rechnen: ${`./start.command --neu${fern() ? ' --gebiet namibia' : ''}`}` : ''}`;
  }
  for (const s of $('models').querySelectorAll('[data-run]')) { const i = S.live && P.models[s.dataset.run]?.init; if (!i) { s.textContent = ''; continue; } const h = (jetzt - i) / 3600; s.textContent = `Lauf ${String(new Date(i * 1000).getUTCHours()).padStart(2, '0')} UTC, ${alter(h)} alt`; s.classList.toggle('altl', h >= 24); }
  const weg = MD.forced;
  $('modT').textContent = weg ? 'Strecken gibt es nur nach ICON und ECMWF, deshalb rechnen diese beiden dort trotz deiner Auswahl.' : `Alle gewählten Modelle bestimmen Urteil, Sicherheit und Thermikzeiten. Die Strecken rechnen mit ${(MD.fields || []).map(F => NAMES[F.model]).join(' und ') || 'ICON und ECMWF'}.`;
}
setInterval(stand, 60000);
function models(D) {
  const have = Object.keys(NAMES).filter(m => D?.point.models[m]), left = have.filter(m => !S.off.includes(m)); $('models').hidden = !D; MD = D;
  $('models').innerHTML = have.map(m => `<button data-m="${m}" aria-pressed="${!S.off.includes(m)}" ${left.length === 1 && left[0] === m ? 'disabled title="Mindestens ein Modell bleibt gewählt"' : ''}><b>${NAMES[m]}</b><span data-run="${m}"></span></button>`).join('') + (S.off.length ? '<button data-m="">Alle</button>' : ''); stand();
}
const weak = (c, last) => S.off.length ? (c && c.n < 2 ? 'Nur eine Modellfamilie gewählt: Ein Vergleich ist nicht möglich, die Einigkeit sagt hier nichts aus. ' : c && c.n < 3 ? 'Nur zwei Modellfamilien gewählt, das schwächt die Aussage. ' : '') + (last && last < cur.point.days.at(-1) ? `Die gewählten Modelle reichen nur bis ${dayN(last, 'long')}. ` : '') : '';
const agree = c => c.n < 2 ? 'nicht prüfbar' : c.conf;
const relia = c => !S.live ? '' : fern() ? 'Fehlerspannen sind für Namibia nicht bekannt. ' : c.err ? `Bei ${c.lead} ${c.lead === 1 ? 'Tag' : 'Tagen'} Vorlauf lag das Potenzial im Test im Mittel ${c.err} km daneben. ` : c.lead > 5 ? 'Für mehr als 5 Tage Vorlauf ist die Treffsicherheit nicht geprüft. ' : '';
const GN = {gut: 'gut', maessig: 'mäßig', offen: 'uneinig', schwach: 'schwach'};
function render() {
  const D = cur, P = D.point;
  const mx = Math.max(300, ...D.list.map(x => x.c.km));
  $('days').innerHTML = D.list.map(x => `<button data-d="${esc(x.day)}" aria-pressed="${x.day === S.day}"><span>${dayN(x.day)} ${dayD(x.day)}</span><span class="bar"><i style="height:${x.c.ok ? 100 * x.c.km / mx : 0}%"></i></span><b>${GN[Briefing.guete(x.c)]}</b><span class="sm">${x.c.ok ? `${hm(x.c.from)}–${hm(x.c.to)}` : 'keine Thermik'}</span></button>`).join('');
  $('runs').textContent = S.live ? `Berechnet ${new Date(P.generated * 1000).toLocaleString('de-DE', {dateStyle: 'short', timeStyle: 'short'})}. Modellläufe (UTC): ` + Object.entries(P.models).map(([m, v]) => `${NAMES[m]} ${v.init ? new Date(v.init * 1000).toISOString().slice(8, 13).replace('T', '. ') + ' Uhr' : ''}`).join(', ') : '';
  show();
}
// Erst sichtbar machen, dann zeichnen: Diagramm und Profil messen ihre Breite
function show() { phases(); if (ph() === 'px') { if (fbSicht !== 'px') fbLade(); } fbSicht = ph(); if (!cur || ph() === 'wb') return renderRoutes(); briefing(); renderDay(); gebiet(); renderRoutes(); }
const sp = (lo, hi) => { const s = Briefing.span(Math.min(lo, hi), Math.max(lo, hi)); return s.eins ? `um ${f0(s.a)}` : `${f0(s.a)}–${f0(s.b)}`; };
const tag = x => `${dayN(x.day, 'long')}, ${dayD(x.day)}`, zeit = f => `${hm(f.von)} bis ${hm(f.bis)} Uhr`;
/* Der rote Faden: Jede Ansicht beantwortet dieselben Fragen in derselben Reihenfolge.
   Urteil, Warum, Wie sicher, Was jetzt. Alles kommt aus dieser einen Stelle, damit Überschrift, Karte und Tabelle dasselbe sagen. */
const km50 = v => f0(Math.round(v / 50) * 50), WT = s => dayN(s, 'long'), datum = s => `${WT(s)}, ${dayD(s)}`;
const tagVor = (s, n) => { const d = dObj(s); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
function risiken(x) { // nach Gewicht sortiert, jedes mit einer Zahl
  const c = x.c, v = vortag(x), o = [];
  if (c.rain > 1) o.push({z: `${f1(c.rain)} mm`, t: 'Regen zwischen 9 und 19 Uhr'}); if (c.cape > 500) o.push({z: `${f0(c.cape)} J/kg`, t: 'Labilität (CAPE), Überentwicklung oder Gewitter möglich'});
  if (c.ws > 35) o.push({z: `${f0(c.ws)} km/h`, t: 'Wind in der Höhe, Thermik kann zerrissen sein'}); if (c.gust > 45) o.push({z: `${f0(c.gust)} km/h`, t: 'Böen am Boden, Start und Landung prüfen'});
  if (v >= 2) o.push({z: `${f1(v)} mm`, t: 'Regen am Vortag, Thermik kann später und schwächer kommen'}); return o;
}
function lagebild() {
  const p = ph(), x = dayX(), c = x.c, f = fen(c), g = Briefing.guete(c), d = fieldDay(), T = WT(x.day), P = cur.point, age = S.live ? (Date.now() / 1000 - P.generated) / 3600 : 0, lead = S.live ? c.lead : 0;
  const L = Briefing.rang(cur.list), B = L[0], andere = L.filter(q => q !== x && ['gut', 'maessig'].includes(Briefing.guete(q.c))), E = andere[0], R = risiken(x);
  const F = c.fams.map(m => ({m, s: x.st[m]})).sort((a, b) => a.s.km - b.s.km), lo = F[0], hi = F.at(-1), zahl = F.filter(q => q.s.hours).length, rot = hm(f?.ende ?? 0), endetFrueher = S.set.res ? `Die Thermik endet mehr als ${resA()} vor ${rot} Uhr: Dann ist die Reserve weg.` : `Die Thermik endet vor ${rot} Uhr: Ohne Reserve droht dann eine Außenlandung.`;
  const tagKnopf = q => `<button data-d="${esc(q.day)}">${datum(q.day)} ansehen</button>`, zu = (k, n) => `<button data-geh="${k}">${n}</button>`, neu = `./start.command --neu${fern() ? ' --gebiet namibia' : ''}`;
  let v, warum = [], stufe = c.n < 2 ? 'gering' : c.conf, wie = [], kippt = [], tun = [], knopf = '', wann = lead > 2 ? `${datum(tagVor(x.day, 2))}, abends` : lead === 2 ? `${datum(tagVor(x.day, 1))}, abends` : lead === 1 ? `${datum(x.day)}, früh am Morgen` : null;
  // Warum: höchstens drei Gründe
  const zeit = c.ok && {z: `${f0(c.to - c.from)} Stunden`, t: `nutzbare Thermik, ${hm(c.from)} bis ${hm(c.to)} Uhr`}, hoch = c.ok && {z: `${f0(c.top)} m`, t: 'höchste Arbeitshöhe über NN'}, kraft = c.ok && {z: `${f1(c.best)} m/s`, t: 'mittleres Steigen in der stärksten Stunde'};
  // Das Tagespotenzial in km ist eine Obergrenze ohne Wind und Reserve. Neben der Strecke in km wirkt es wie ein Widerspruch, deshalb hier nur der Abstand der Modelle in Prozent
  const diff = c.max ? Math.round((1 - c.min / c.max) * 20) * 5 : 0;
  warum = g === 'offen' ? [c.n < 2 ? {z: '1 Modell', t: 'gewählt, für ein Urteil braucht es mindestens zwei'} : {z: `${diff} %`, t: `weniger Streckenleistung sieht ${NAMES[lo.m]} als ${NAMES[hi.m]}`}, zeit, hoch]
    : g === 'schwach' ? [{z: `${zahl} von ${c.n}`, t: 'Modellen sehen nutzbare Thermik'}, {z: `${km50(c.max)} km`, t: 'rechnerische Obergrenze im optimistischsten Modell'}, R[0] || (c.ok ? hoch : {z: `${f0(c.ws)} km/h`, t: 'Wind in der Höhe'})] : [zeit, hoch, kraft]; // Risiken sprechen gegen das Fliegen und stehen deshalb unter „kippen“
  // Wie sicher
  if (c.n < 2) wie.push('Mit nur einem Modell ist kein Vergleich möglich.');
  else if (g === 'schwach' && c.max < 250) { stufe = c.n > 2 && lead < 5 && !fern() ? 'hoch' : 'mittel'; wie.push(c.max < 50 ? 'Kein Modell sieht Thermik, die für eine Strecke reicht.' : `Kein Modell kommt über ${km50(c.max + 25)} km, selbst ohne Wind und Reserve.`); }
  else wie.push(c.conf === 'hoch' ? `Alle ${c.n} Modelle sind sich einig, die Streckenleistung unterscheidet sich ${diff < 5 ? 'kaum' : `um höchstens ${diff} %`}.` : c.conf === 'mittel' ? (diff < 5 ? 'Die Modelle sehen fast die gleiche Streckenleistung, unterscheiden sich aber im Tagesverlauf.' : `Das schwächste Modell (${NAMES[lo.m]}) sieht rund ${diff} % weniger Streckenleistung als das stärkste (${NAMES[hi.m]}).`) : `Die Modelle widersprechen sich: ${NAMES[lo.m]} sieht rund ${diff} % weniger Streckenleistung als ${NAMES[hi.m]}.`);
  // Was das Urteil kippen würde
  if (g === 'offen') { if (c.n > 1) kippt.push('Sehen beim nächsten Lauf alle Modelle einen guten Tag, lohnt er sich. Sehen die meisten einen schwachen, nicht.'); }
  else if (g === 'schwach') { if (c.max >= 250) kippt.push(`${NAMES[hi.m]} behält recht: Dann ist doch eine Strecke möglich.`); }
  else if (c.n > 1 && c.min < .8 * c.km && (p === 'p3' || !cur.fields.some(F => F.model.slice(0, 4) === lo.m.slice(0, 4)))) kippt.push( // ab zwei Tagen vorher muss die Strecke in ICON und ECMWF ohnehin aufgehen
    `${NAMES[lo.m]} behält recht: Dann ist der Tag rund ${Math.round((1 - c.min / c.km) * 20) * 5} % schwächer.`);
  const risk = () => { if (g !== 'schwach') kippt.push(...R.filter(q => !warum.includes(q)).map(q => `${q.z} ${q.t}.`)); };
  const gegen = 'Steigen, Wolken und Wind in SkySight oder TopMeteo gegenprüfen.', amt = 'NOTAM und Luftraum in der amtlichen Quelle prüfen.';
  const streckeWeg = () => { if (Z?.z) kippt.push(endetFrueher); };
  // Strecke, auf die sich das Urteil ab zwei Tagen vorher stützt
  const Z = p === 'p2' || p === 'p1' ? wahl() : null, abT = a => a.von === a.bis ? `Abflug ${hm(a.von)} Uhr` : `Abflug ${hm(a.von)} bis ${hm(a.bis)} Uhr`, dreh = Z?.pfeil == null ? '' : Z.pfeil ? ', im Uhrzeigersinn' : ', gegen den Uhrzeigersinn';
  if (Z?.z) { const s = ['gering', 'mittel', 'hoch'], i = Math.min(s.indexOf(stufe), s.indexOf(Z.s.stufe)); if (i < s.indexOf(stufe)) stufe = s[i]; const G = Z.s.gruende.filter(q => !/Einigkeit|uneinig|Modellfamilie/.test(q)); if (G.length) wie.push(`Strecke: ${G.join(', ')}.`); }
  if (p === 'p3') {
    const best = B === x, gleich = !best && Briefing.guete(B.c) === g && c.km >= .9 * B.c.km;
    if (g === 'gut' || g === 'maessig') { v = best ? `${T} ${g === 'gut' ? 'freihalten' : 'für eine kürzere Strecke vormerken'}` : gleich ? `${T} auch freihalten, fast gleichauf mit ${WT(B.day)}` : `${T} nur als Reserve, ${WT(B.day)} ist besser`; tun.push(best ? E ? `${T} freihalten, ${datum(E.day)} als Reserve.` : `${T} freihalten, ein Reservetag zeichnet sich nicht ab.` : gleich ? `Beide Tage freihalten und später entscheiden.` : `${datum(B.day)} zuerst freihalten.`); if (!best) knopf = tagKnopf(B); }
    else if (g === 'offen') { v = `${T} noch nicht entscheiden`; tun.push('Nichts fest zusagen und nichts absagen.'); if (E) { tun.push(`Besser abgesichert ist ${datum(E.day)}`); knopf = tagKnopf(E); } if (lead > 1) wann = 'morgen Abend'; }
    else { v = `${T} nicht freihalten`; tun.push(E ? `Besser passt ${datum(E.day)}` : 'Kein Tag im Zeitraum lohnt sich bisher.'); if (E) knopf = tagKnopf(E); if (!E && lead > 1) wann = 'morgen Abend'; }
    risk();
  } else if (p === 'px') {
    const q = plan_(), fl = S.igc.find(e => e.date === S.day && e.km); v = q && fl ? `${T}: ${f0(fl.km)} km geflogen, ${f0(q.km)} km geplant` : fl ? `${T}: ${f0(fl.km)} km geflogen, ohne gespeicherten Plan` : q ? `${T}: Flug laden, dann vergleichen` : `${T}: noch nichts auszuwerten`;
    warum = [fl && {z: `${f0(fl.v)} km/h`, t: q?.v.kmh ? `Schnitt (${schnittT(fl)}), gerechnet waren ${f0(q.v.kmh)} km/h` : `Schnitt (${schnittT(fl)})`}, fl && {z: `${f1(fl.climb)} m/s`, t: 'gemessenes Steigen im Kreis'}, q && !fl && {z: `${f0(q.km)} km`, t: 'geplante Strecke'}, q && !fl && q.v.kmh && {z: `${f0(q.v.kmh)} km/h`, t: 'gerechneter Schnitt'}]; stufe = null; kippt = [];
    wie = [fl ? 'Ein einzelner Flug zeigt noch nicht, ob die Prognose passt. Wind, Umwege und Taktik stecken mit im Schnitt.' : 'Ohne geladenen Flug gibt es kein Urteil über die Prognose.']; tun = [fl ? 'Leistungsfaktor unten mit mehreren Flügen abgleichen.' : 'IGC-Datei unten laden.']; wann = null;
    if (fl && c.ok) wie.unshift(`Gerechnet waren höchstens ${f1(c.best)} m/s Steigen, nutzbare Thermik von ${hm(c.from)} bis ${hm(c.to)} Uhr und bis ${f0(c.top)} m über NN.${fl.hoch ? ` Du hast deine Aufwinde im Mittel in ${f0(Math.round(fl.hoch / 10) * 10)} m verlassen.` : ''}`);
    if (S.live && lead > 0 && !fl) { v = `${T} ist noch nicht geflogen`; tun = ['Nach dem Flug die IGC-Datei unten laden.']; }
  } else if (d < 0) { v = `${T}: Strecke noch nicht planbar`; stufe = null; warum = [zeit, hoch].filter(Boolean); wie = ['Streckendaten reichen fünf Tage weit, deshalb gibt es für diesen Tag noch kein Urteil zur Strecke.']; kippt = []; tun = ['Bis dahin nur den Tag selbst beobachten.']; knopf = zu('p3', 'Tage vergleichen'); wann = 'morgen Abend'; }
  else if (p !== 'p2' && age > 36) { v = 'Kein Urteil: Prognose zu alt'; stufe = null; warum = [{z: `${f0(age)} Stunden`, t: 'alt ist die geladene Prognose'}]; wie = ['Für eine Entscheidung am Vorabend oder am Flugtag braucht es einen aktuellen Lauf.']; kippt = []; tun = [`Neu rechnen: ${neu}`]; wann = null; }
  else if (p === 'p0' && planStand()) {
    const q = planStand(), u = q.u, a = q.v.abf ? `: ${abT(q.v.abf)}` : ''; if (q.b) kippt.push(endetFrueher); risk();
    if (q.art === 'neu') {
      v = `${u.haelt ? 'Plan hält' : 'Plan ändern'}${u.haelt ? a : ''}`; const W = [...(u.haelt ? [] : u.gruende), ...u.abweichungen].slice(0, 3).map(s => ({t: s + '.'})); if (W.length) warum = u.haelt ? [...W, zeit, hoch].filter(Boolean).slice(0, 3) : W;
      tun.push(u.haelt ? 'Nach Plan vorbereiten.' : 'Andere Strecke wählen oder verzichten.'); if (!u.haelt) { knopf = zu('p1', 'Neue Strecke wählen'); kippt = []; } if (q.anders) wie.push('Flugzeug, Schwellen, Reserve oder Modellauswahl sind seit dem Speichern geändert, ein Teil der Abweichung kann daher kommen.');
    } else if (q.art === 'gleich' && !q.v.abf) { // gleiche Prognose, aber die gewählte Reserve ist strenger geworden oder war nie erfüllt
      v = q.v.geht && S.set.res ? 'Plan passt nicht zur gewählten Reserve' : 'Plan ist so nicht zu schaffen'; warum = [{t: `Keine Abflugzeit bringt dich in allen Modellen ${mitR()} ins Ziel.`}, zeit, hoch].filter(Boolean); wie.unshift('Seit dem Speichern wurde nicht neu gerechnet.'); kippt = []; tun.push('Kürzere Strecke wählen oder bewusst weniger Reserve einstellen.'); knopf = zu('p1', 'Neue Strecke wählen');
    } else if (q.art === 'gleich') { v = 'Plan noch nicht neu geprüft'; wie.unshift('Seit dem Speichern wurde nicht neu gerechnet.'); tun.push(`Vor dem Start neu rechnen: ${neu}`); }
    else { v = `Dein Plan${a || `: keine Abflugzeit ${mitR()}`}`; wie.unshift('Im Rückblick ist nur ein Modelllauf archiviert, ob der Plan gehalten hätte, ist nicht prüfbar.'); }
    tun.push('Himmel und aktuelle Messwerte ansehen.', amt); wann = null;
  } else if (p === 'p0') {
    v = g === 'schwach' ? `${T}: keine Strecke` : g === 'offen' ? `${T}: Modelle uneinig, kein klares Urteil` : `${T} trägt, aber es fehlt ein Plan`; tun.push(g === 'schwach' ? 'Strecke absagen, für Platzflüge den Himmel beobachten.' : g === 'offen' ? 'Himmel und aktuelle Messwerte abwarten, nur eine kurze Strecke mit Ausweichplatz vorbereiten.' : 'Strecke unter „Vorabend“ auswählen und speichern.'); if (g !== 'schwach') { knopf = zu('p1', 'Strecke wählen'); tun.push(amt); } risk(); wann = null;
  } else { // p2 und p1
    const eigen = Z?.eigen, was = eigen ? 'deine Aufgabe' : Z?.z ? `${f0(Z.z.km)} km` : '';
    if (g === 'schwach') { v = `${T}: keine Strecke planen`; tun.push(E ? `Ausweichen auf ${datum(E.day)}` : 'Kein anderer Tag im Zeitraum lohnt sich bisher.'); if (E) knopf = tagKnopf(E); }
    else if (g === 'offen') { v = `${T} noch nicht entscheiden`; tun.push('Strecke vorbereiten, aber nicht festlegen.'); if (E) { tun.push(`Ausweichtag: ${datum(E.day)}`); } if (lead > 2) wann = 'morgen Abend'; streckeWeg(); }
    else if (!Z || !Z.z) { v = eigen ? `${T}: deine Aufgabe ist zu lang` : `${T}: keine Strecke ${mitR()}`; wie.push(eigen ? `Keine Abflugzeit schafft die Aufgabe in allen Modellen ${mitR()}.` : `Die Rechnung findet keine Strecke, die ${mitR()} ankommt.`); tun.push(eigen ? 'Aufgabe kürzen oder Wendepunkte tauschen.' : 'Platznah planen oder eine eigene, kurze Aufgabe prüfen.'); }
    else {
      const vor = stufe === 'gering' ? ' mit Vorbehalt' : lead > (p === 'p2' ? 2 : 1) ? ' voraussichtlich' : ''; v = p === 'p2' ? `${T}${vor} planen: ${was}${dreh}` : `${T}${vor} fliegen: ${was}, ${abT(Z.z.ab)}${dreh}`; streckeWeg();
      tun.push(p === 'p2' ? 'Plan A und Plan B auf der Karte vergleichen.' : 'Strecke auf der Karte ansehen und als Plan speichern.', gegen); if (p === 'p1') tun.push(amt); else if (E) tun.push(`Ausweichtag: ${datum(E.day)}`);
    }
    risk();
  }
  if (S.live && lead > 0 && age > 24 && age <= 36 && p !== 'px') tun.unshift(`Prognose ist ${f0(age)} Stunden alt, neu rechnen: ${neu}`);
  if (!S.live) wann = null;
  return {v, f, ab: (Z?.z?.ab && ['gut', 'maessig', 'offen'].includes(g) ? Z.z.ab : p === 'p0' && d >= 0 && planStand()?.v.abf) || null, warum: warum.filter(Boolean).slice(0, 3), stufe, wie, kippt: kippt.slice(0, 3), tun, knopf, wann, g};
}
function faden() { // was zuletzt entschieden wurde und was sich seitdem geändert hat
  const k = planKey(), a = frei[k], q = plan_(), z = []; if (a) z.push(`freigehalten am ${uhrT(a.am)}`); if (q) z.push(`Plan über ${f0(q.km)} km gespeichert am ${uhrT(q.am)}`);
  if (!z.length) return '<b>Zuletzt entschieden:</b> für diesen Tag noch nichts.'; const l = q && (!a || q.am >= a.am) ? q : a, w = S.live && cur.point.generated > l.gen && ph() === 'p0' && q ? 0 : S.live && cur.point.generated > l.gen ? Briefing.abweichung(l.v, tagWerte()) : null;
  return `<b>Zuletzt entschieden:</b> ${a && q && a.am > q.am ? z.reverse().join(', ') : z.join(', ')}.${w === 0 ? '' : ` <b>Seitdem:</b> ${!S.live ? 'im Rückblick kein neuer Lauf.' : !w ? 'noch keine neue Prognose.' : w.length ? esc(w.join(', ')) + '.' : 'nichts Wesentliches geändert.'}`}`;
}
const tagWerte = () => { const c = dayX().c; return {km: c.km, von: c.ok ? c.from : null, bis: c.ok ? c.to : null, top: c.top || 0, ws: c.ws || 0, rain: c.rain || 0}; };
let bild = null;
/* gewählten Tag und gewählte Datenquelle in den schmalen Leisten sichtbar machen, ohne die Seite zu bewegen */
const zeig = () => { for (const q of ['#days', '.wahl .seg']) { const l = document.querySelector(q), k = l?.querySelector('[aria-pressed=true]'); if (k && l.scrollWidth > l.clientWidth) l.scrollLeft += k.getBoundingClientRect().left - l.getBoundingClientRect().left - (l.clientWidth - k.offsetWidth) / 2; } };
/* Tagesband: der Verlauf des Steigens über den Tag. Helle Fläche: Median der Modelle, blasser Saum: optimistischstes Modell, Linie: vorsichtigstes.
   Darunter das Abflugfenster und die Reservestunde, damit das Urteil auf einen Blick nachprüfbar ist */
function tagband() {
  const el = $('band'), x = cur && dayX(), weg = !x || !bild || ph() === 'px' || x.c.max < 50; el.toggleAttribute('hidden', weg); if (weg) return;
  const P = cur.point, W = el.clientWidth || 600, schmal = W < 560, oben = 30, H = 178, u = 118, h0 = 7, h1 = 21, X = h => 14 + (h - h0) / (h1 - h0) * (W - 28), F = x.c.fams, hs = []; for (let h = h0; h <= h1; h++) hs.push(h);
  const V = hs.map(h => F.map(m => { const i = h - P.h0; if (i < 0 || i >= P.nh) return 0; const v = +P.models[m].climb[x.d * P.nh + i]; return Number.isFinite(v) ? Math.max(0, v) : 0; })), med = V.map(v => Core.median(v)), lo = V.map(v => Math.min(...v)), hi = V.map(v => Math.max(...v)), top = Math.max(1.5, ...hi) * 1.05, Y = v => u - v / top * (u - oben);
  const L = a => a.map((v, i) => `${X(hs[i]).toFixed(1)} ${Y(v).toFixed(1)}`), f = bild.f, ab = bild.ab; let s = `<path d="M${X(h0)} ${u}L${L(hi).join('L')}L${X(h1)} ${u}Z" class="saum"/><path d="M${X(h0)} ${u}L${L(med).join('L')}L${X(h1)} ${u}Z" class="mitte"/>${F.length > 1 ? `<path d="M${L(lo).join('L')}" class="tief"/>` : ''}`;
  const pk = med.indexOf(Math.max(...med)); if (med[pk] >= .3) s += `<text x="${X(hs[pk])}" y="${Math.max(14, Y(hi[pk]) - 7)}" text-anchor="middle" class="stark">${f1(x.c.best || med[pk])} m/s Steigen</text>`; else s += `<text x="${W / 2}" y="${u - 30}" text-anchor="middle" class="stark">Keine nutzbare Thermik</text>`;
  s += `<path d="M${X(h0)} ${u}H${X(h1)}" class="achse"/>`; for (const h of hs) { if (h % (schmal ? 3 : 2)) continue; s += `<path d="M${X(h)} ${u}v5" class="achse"/><text x="${X(h)}" y="${u + 20}" text-anchor="middle">${h}</text>`; }
  if (!schmal && F.length > 1 && med[pk] >= .3) s += `<text x="14" y="14">Helle Fläche: Mitte der Modelle, Saum: optimistischstes, Linie: vorsichtigstes</text>`;
  if (f && ph() !== 'p3' && (ab || !['schwach', 'offen'].includes(bild.g))) { s += `<path d="M${X(f.bis)} ${oben + 4}V${u}" class="ziel"/><rect x="${X(f.bis)}" y="${u - 4}" width="${X(f.ende) - X(f.bis)}" height="8" class="res"/>`;
    if (ab) { const a = X(ab.von) - 5, b = X(ab.bis) + 5; s += `<rect x="${a}" y="${u - 4}" width="${b - a}" height="8" rx="4" class="abf"/>`; }
    const y = u + 46; const eng = ab && X(ab.von) + (ab.von === ab.bis ? 80 : 142) > Math.min(W - 14, X(f.ende)) - (schmal ? 118 : S.set.res ? 300 : 220); s += ab ? `<text x="${eng ? Math.max(150, X(ab.bis) + 5) : Math.max(14, X(ab.von) - 5)}" y="${y}" class="abt"${eng ? ' text-anchor="end"' : ''}>Abflug ${ab.von === ab.bis ? hm(ab.von) : `${hm(ab.von)} bis ${hm(ab.bis)}`}</text>` : ''; s += `<text x="${Math.min(W - 14, X(f.ende))}" y="${y}" text-anchor="end">${schmal ? `Ankunft bis ${hm(f.bis)}` : `Ankunft bis ${hm(f.bis)}, ${S.set.res ? `danach ${resA()} Reserve` : 'ohne Reserve'}`}</text>`; }
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('height', H); el.setAttribute('aria-label', f ? `Steigen über den Tag, nutzbar von ${hm(f.von)} bis ${hm(f.ende)} Uhr, stärkste Stunde ${hs[pk]} Uhr mit ${f1(med[pk])} Meter pro Sekunde.` : 'Steigen über den Tag, keine nutzbare Thermik.'); el.innerHTML = s;
}
function briefing() {
  const p = ph(), x = dayX(), P = cur.point, b = bild = lagebild(), last = cur.list.at(-1).day, vorher = S.live && S.ph && p !== 'px' && x.c.lead > ({p3: 9, p2: 2, p1: 1, p0: 0})[p];
  $('brief').hidden = $('mehr').hidden = false; { // Vor dem Doppelpunkt steht die Entscheidung. Steht dort nur der Wochentag, ist der Teil dahinter die Aussage
    const i = b.v.indexOf(': '), a = b.v.slice(0, i), z = b.v.slice(i + 2).replace(/^./, q => q.toUpperCase()), nur = !/\s/.test(a), [g1, g2] = nur ? [z, a] : [a, z];
    $('verdict').innerHTML = i < 0 ? esc(b.v) : `${esc(g1)}<span class="vh">, </span><span class="zus">${esc(g2)}</span>`; } tagband(); zeig();
  $('lead').textContent = [`${datum(x.day)}, ${P.name || S.place.name}.`, vorher && `Vorschau: Der Flugtag ist erst ${x.c.lead === 1 ? 'morgen' : `in ${x.c.lead} Tagen`}.`, !S.live && (DEMOS[S.demo]?.tag ? 'Rückblick mit dem Prognosestand vom Morgen des Flugtags.' : 'Rückblick mit archivierten Kurzfristprognosen vom Juli 2026.'), S.live && fern() && 'Zeiten sind Ortszeit.', S.live && !P.exact && 'Aus dem 30-km-Raster gemittelt, im Gebirge gröber.', weak(x.c, last).trim()].filter(Boolean).join(' ');
  const frK = p === 'p3' && ['gut', 'maessig'].includes(b.g) || p === 'p3' && frei[planKey()] ? `<button data-frei class="${frei[planKey()] ? '' : 'pri'}">${frei[planKey()] ? 'Freihalten aufheben' : `${WT(x.day)} freihalten`}</button>` : '';
  $('brief').innerHTML = `<p class="faden">${faden()}</p><div class="drei">${b.warum.length ? `<div><h2>Warum</h2><ul class="warum">${b.warum.map(q => `<li>${q.z ? `<b>${esc(q.z)}</b> ` : ''}<span>${esc(q.t)}</span></li>`).join('')}</ul></div>` : ''}
    <div><h2>Wie sicher</h2>${b.stufe ? `<p class="st st-${b.stufe}"><i></i><i></i><i></i><b>${b.stufe}</b></p>` : ''}${b.wie.map(t => `<p>${esc(t)}</p>`).join('')}${b.kippt.length ? `<h3>Was das Urteil kippen kann</h3><ul>${b.kippt.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div><div><h2>Was jetzt zu tun ist</h2><ul>${b.tun.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${b.wann ? `<p><b>Wieder nachsehen:</b> ${esc(b.wann)}.</p>` : ''}${frK || b.knopf ? `<div class="row">${frK}${b.knopf}</div>` : ''}</div></div>`;
  tage();
}
function tage() { // alle Tage im Vergleich, eingeklappt
  if (ph() !== 'p3') return; const L = Briefing.rang(cur.list), mx = Math.max(300, ...L.map(q => q.c.max)), W = {gut: 'gut', maessig: 'mäßig', offen: 'Modelle uneinig', schwach: 'schwach'};
  $('tage').innerHTML = L.map(q => `<button class="rank" data-d="${esc(q.day)}" aria-pressed="${q.day === S.day}"><b>${dayN(q.day)} ${dayD(q.day)}</b><span class="t">${q.c.max ? `<i style="left:${100 * q.c.min / mx}%;width:${100 * (q.c.max - q.c.min) / mx}%"></i>` : ''}</span><span>${W[Briefing.guete(q.c)]}</span></button>`).join('') + '<p class="sm mut" style="margin-top:10px">Balken: Tagespotenzial vom vorsichtigsten bis zum optimistischsten Modell. Es ist ein Vergleichswert für Tage, keine Streckenzusage. Gut heißt ab 500 km, schwach unter 250 km.</p>';
}
const ab_ = a => a.von === a.bis ? `Abflug nur um ${hm(a.von)} Uhr` : `Abflug zwischen ${hm(a.von)} und ${hm(a.bis)} Uhr${a.luecke ? ', mit Lücken dazwischen' : ''}`;
function vortag(x) { // Regen am Tag davor, Median der Modellfamilien
  if (!x.d) return null; const P = cur.point, st = {}; for (const m in P.models) { if (S.off.includes(m)) continue; const y = Core.dayStats(P.models[m], x.d - 1, P.nh, P.h0, S.set, tempoB(cur, P.days[x.d - 1])); if (y.valid) st[m] = y; }
  return Object.keys(st).length ? Core.median(Core.family(st).map(m => st[m].rain)) : null;
}
function tipps(x) {
  const d = fieldDay(), h = homeP(), w = d < 0 ? null : Briefing.wind(cur.fields[0], d, 14, h), P = cur.point, el = Core.median(x.c.fams.map(m => P.models[m].elev || 0)), cu = x.c.fams.map(m => Briefing.mittags(P, m, x.d, 'cu')).filter(v => v != null);
  return Briefing.hinweise(x.c, el, vortag(x), w, cu.length ? Core.median(cu) : null).map(q => `<p${q.warn ? ' class="warn"' : ''}>${esc(q.t)}</p>`).join('');
}
function einig(x) { // Größen, die jedes Modell selbst liefert
  const P = cur.point, wo = [['low', 'Tiefe Wolken'], ['mid', 'Mittelhohe Wolken'], ['high', 'Hohe Wolken']].map(([k, n]) => [n, x.c.fams.map(m => Briefing.mittags(P, m, x.d, k)).filter(v => v != null)]).filter(q => q[1].length > 1), s = x.c.fams.map(m => x.st[m]), t = s.filter(q => q.hours).map(q => q.top), a = k => s.map(q => q[k]), z = (L, u, r) => { const lo = Math.round(Math.min(...L) / r) * r, hi = Math.round(Math.max(...L) / r) * r; return u === 'mm' && !hi ? 'kein nennenswerter' : lo === hi ? `alle um ${f0(lo)} ${u}` : `${f0(lo)} bis ${f0(hi)} ${u}`; };
  if (s.length < 2) return '<p>Mit nur einer Modellfamilie gibt es keinen Vergleich.</p>';
  return `<table><tbody><tr><td>Höchste Arbeitshöhe</td><td>${t.length ? z(t, 'm', 100) : 'keine'}${t.length && t.length < s.length ? `<br><small>${s.length - t.length} ohne Thermik</small>` : ''}</td></tr><tr><td>Wind in der Höhe</td><td>${z(a('ws'), 'km/h', 5)}</td></tr><tr><td>Regen 9 bis 19 Uhr</td><td>${z(a('rain'), 'mm', 1)}</td></tr>${wo.map(([n, v]) => `<tr><td>${n} 11 bis 16 Uhr</td><td>${z(v, '%', 10)}</td></tr>`).join('')}</tbody></table><p class="sm mut" style="margin-top:8px">${s.length} Modellfamilien, jede mit eigenen Werten.${wo.length ? '' : ' Wolken fehlen in diesen Daten.'}</p>`;
}
const STUF = [[750, 'sehr gut, ab 750 km', .92], [500, 'gut, 500 bis 750 km', .62], [250, 'mäßig, 250 bis 500 km', .34], [1, 'schwach, unter 250 km', .13]];
const GF = 'light-dark(#0b7a3b,#5fdc8f)';
let geb = null;
const geb_ = () => cur?.point.gebiet || 'europa', fern = () => geb_() !== 'europa'; // Rückblicke liegen in Europa
const grad = (la, lo) => `${Math.abs(la).toFixed(2)}° ${la < 0 ? 'S' : 'N'}, ${Math.abs(lo).toFixed(2)}° ${lo < 0 ? 'W' : 'O'}`.replace(/\./g, ',');
function gebiet() { // Karte: wo der Tag für Streckenflug am besten ist
  const p = ph(), d = fieldDay(); if (p !== 'p3') return; $('secGeb').hidden = d < 0; if (d < 0) return;
  const key = JSON.stringify([d, S.set, cur.fields.map(F => F.model)]); cur.geb ||= {}; const G = cur.geb[key] ||= Briefing.gebiet(cur.fields, d, S.set); geb = G; if (!G) { $('secGeb').hidden = true; return; }
  const {K, la0, la1, lo0, lo1} = G, W = 600, kx = (lo1 - lo0) * 111.2 * Math.cos((la0 + la1) / 2 * Math.PI / 180), ky = (la1 - la0) * 111.2, H = Math.round(W * ky / kx), X = o => (o - lo0) / (lo1 - lo0) * W, Y = a => (1 - (a - la0) / (la1 - la0)) * H, w = W / K, h = H / K, T = cur.terrain, sh = shade(T), home = homeP();
  let s = `<rect width="${W}" height="${H}" fill="var(--bg)"/>`, e = '';
  for (let k = 0; k < K * K; k++) {
    const v = G.wert[k], i = k % K, j = k / K | 0, x = i * w, y = H - (j + 1) * h, st = v == null ? null : STUF.find(q => v >= q[0]); if (st) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" shape-rendering="crispEdges" fill="${GF}" fill-opacity="${st[2]}"/>`;
    if (G.best[k]) { const b = (a, c) => a >= 0 && c >= 0 && a < K && c < K && G.best[c * K + a]; if (!b(i - 1, j)) e += `M${x} ${y}v${h}`; if (!b(i + 1, j)) e += `M${x + w} ${y}v${h}`; if (!b(i, j + 1)) e += `M${x} ${y}h${w}`; if (!b(i, j - 1)) e += `M${x} ${y + h}h${w}`; }
  }
  if (sh) s += `<image href="${sh}" x="${X(T.lo0)}" y="${Y(T.la1)}" width="${X(T.lo1) - X(T.lo0)}" height="${Y(T.la0) - Y(T.la1)}" preserveAspectRatio="none"/>`;
  s += Grund.linien(geb_(), {la0, la1, lo0, lo1}, X, Y);
  s += `<path d="${e}" stroke="var(--bg)" data-w="7" stroke-linecap="round" fill="none"/><path d="${e}" stroke="var(--red)" data-w="3.5" stroke-linecap="round" fill="none"/>` + '<g class="ort" pointer-events="none"></g>';
  s += `<g data-m="${X(home[1])} ${Y(home[0])}"><circle r="7" fill="var(--ink)" stroke="var(--bg)" stroke-width="3"/></g>`;
  $('gebiet').innerHTML = s; Karte.setze($('gebiet'), {W, H, kx, ky, key: `${la0} ${lo0}`, gebiet: geb_(), geo: {la0, la1, lo0, lo1}, kand: cur.kand ||= Grund.kandidaten(geb_(), {la0, la1, lo0, lo1}, air), frei: [[X(home[1]), Y(home[0]), -9, -9, 9, 9]]});
  const lagT = z => { const km = Core.dist(home, z.kern), g = Math.atan2((z.kern[1] - home[1]) * Math.cos(home[0] * Math.PI / 180), z.kern[0] - home[0]) * 180 / Math.PI; return `${km < 40 ? 'rund um deinen Platz' : `rund ${f0(Math.round(km / 10) * 10)} km im ${Briefing.richtung(g)}`}, bei ${esc(near(z.kern))}`; }, n = cur.fields.length;
  $('gebT').textContent = `${tag(dayX())}: ` + (G.zonen.length ? `Der größte zusammenhängende Schwerpunkt liegt ${lagT(G.zonen[0]).replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c))}.` : !G.klar ? 'Kein klarer Schwerpunkt, die Unterschiede in der Fläche sind klein oder die Thermik ist überall schwach.' : 'ICON und ECMWF sehen die besten Bereiche an verschiedenen Orten, deshalb ist keiner markiert.');
  $('gebL').innerHTML = `<h3 style="margin-bottom:8px">Rechnerische Obergrenze über den ganzen Tag</h3><p class="sm mut">Ohne Wind, Umwege und Reserve. Eine geplante Strecke ist deutlich kürzer.</p><div class="key">${STUF.map(q => `<i style="background:${GF};opacity:${q[2]}"></i><span>${q[1]}</span>`).join('')}<i style="border:3px solid var(--red)"></i><span>${n > 1 ? 'beste Bereiche, in ICON und ECMWF' : `beste Bereiche, nur nach ${srcs()}`}</span></div>${G.zonen.length > 1 ? `<p>Weitere Bereiche: ${G.zonen.slice(1, 4).map(lagT).join('; ')}.</p>` : ''}<p class="sm mut">${n > 1 ? 'Die Farbe zeigt das vorsichtigere der beiden Modelle.' : 'Die Farbe zeigt nur ein Modell, ein Vergleich fehlt.'} Lufträume sind hier nicht eingerechnet, das Raster ist rund 30 km grob. Tippe auf die Karte für Werte. Zoomen: Knöpfe, Doppelklick oder zwei Finger.</p>`; $('gebP').innerHTML = '';
}
$('gebiet').onclick = e => { const G = geb; if (!G || !cur) return; const [a, b] = Karte.punkt($('gebiet'), e), i = Math.min(G.K - 1, a * G.K | 0), j = G.K - 1 - Math.min(G.K - 1, b * G.K | 0), k = j * G.K + i, o = [G.la0 + (G.la1 - G.la0) * (j + .5) / G.K, G.lo0 + (G.lo1 - G.lo0) * (i + .5) / G.K];
  $('gebP').innerHTML = `<p><b>Bei ${esc(near(o))}:</b> ${cur.fields.map((F, m) => `${NAMES[F.model]} ${G.je[m][k] == null ? 'ohne Daten' : 'um ' + f0(Math.round(G.je[m][k] / 50) * 50) + ' km'}`).join(', ')}.</p>`; };
const drehung = x => `${x.uhr ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn'}, zuerst nach ${x.nach}`;
function rumText(u, Fs, d) { // Empfehlung zur Umlaufrichtung mit Begründung je Schenkel
  if (!u) return ''; if (u.art === 'keine') return '<p><b>Umlaufrichtung:</b> nicht vergleichbar, in keiner Richtung kommt die Rechnung vor dem Thermikende an.</p>';
  const je = u.diff && Fs.map((F, i) => `${NAMES[F.model]} ${u.diff[i] >= 0 ? '+' : '−'}${f0(Math.abs(u.diff[i]))}`).join(', '), mi = u.diff && Math.min(...u.diff), ma = u.diff && Math.max(...u.diff);
  const t = u.art === 'nur' ? `<b>Besser ${drehung(u.gut)}.</b> Andersherum kommt die Rechnung nicht in jedem Modell rechtzeitig an.` : u.art === 'klar' ? `<b>Besser ${drehung(u.gut)}:</b> ${f0(mi) === f0(ma) ? `rund ${f0(mi)}` : `${f0(mi)} bis ${f0(ma)}`} km/h schneller als andersherum.` : u.art === 'gleich' ? `<b>Umlaufrichtung fast egal,</b> der Unterschied liegt unter 3 km/h.` : `<b>Umlaufrichtung unklar:</b> Die Modelle geben keine einheitliche Antwort (${je} km/h für ${drehung(u.gut)}).`;
  const tab = (n, x) => x.je[0] ? `<p style="margin:10px 0 0"><b>${n}: ${drehung(x)}</b>, Abflug ${hm(x.je[0].t0)}, ${f0(x.je[0].r.v)} km/h</p><div class="tbl"><table><thead><tr><th>Schenkel</th><th>Uhrzeit</th><th>Steigen</th><th>Höhe m</th><th>Wind längs</th><th>km/h</th></tr></thead><tbody>${Briefing.etappen(Fs[0], d, {pts: x.pts, ...x.je[0]}).map(q => `<tr><td>${q.nach}, ${f0(q.km)} km</td><td>${hm(q.von)}–${hm(q.bis)}</td><td>${f1(q.steigen)}</td><td>${f0(Math.round(q.hoehe / 50) * 50)}</td><td>${Math.abs(q.laengs) < 1 ? '0' : (q.laengs > 0 ? '+' : '−') + f0(Math.abs(q.laengs))}</td><td>${f0(q.v)}</td></tr>`).join('')}</tbody></table></div>` : `<p style="margin:10px 0 0"><b>${n}: ${drehung(x)}</b>, nach ${NAMES[Fs[0].model]} kein Flug mit rechtzeitiger Ankunft.</p>`;
  return `<p>${t}${u.knapp ? ' Beides geht nur ohne die eingestellte Reserve.' : ''}</p><details><summary>Beide Richtungen im Vergleich</summary>${tab(u.art === 'gleich' || u.art === 'uneins' ? 'Richtung 1' : 'Empfohlen', u.gut)}${tab(u.art === 'gleich' || u.art === 'uneins' ? 'Richtung 2' : 'Andersherum', u.schlecht)}<p class="sm mut" style="margin-top:8px">Nach ${NAMES[Fs[0].model]}, gerechnete Flughöhe über NN. Wind längs: plus ist Rückenwind. Jede Richtung mit ihrer schnellsten Abflugzeit.</p></details>`;
}
let fokusZu = '';
const fokusB = () => { for (const b of $('routes').querySelectorAll('[data-fokus]')) { const an = +b.dataset.fokus === fokus; b.setAttribute('aria-pressed', an); b.textContent = an ? 'Alle Strecken zeigen' : 'Nur diese Strecke zeigen'; } };
function lauf(pts, Fr, d, f, set = S.set) { const sw = Core.sweep(Fr, d, pts, set); return {sw, ab: f && Briefing.abflug(sw, f.bis), b: f && schnell(sw, f)}; }
function ziel(o, d) { // aus der rechnerischen Obergrenze eine Strecke mit der eingestellten Reserve machen, in der besseren Umlaufrichtung
  const c = dayX().c, f = fen(c), Fr = o.alt ? cur.fields : [cur.fields[0]], lo = o.alt ? Math.min(o.km, o.alt) : o.km; o.z = null; o.pfeil = null;
  // In Schritten von 10 km kürzen: höchstens 85 % der Obergrenze, bis eine halbe Stunde Spielraum beim Abflug bleibt. Sonst gilt die längste Strecke mit nur einer Abflugzeit
  if (f) for (let k = Math.floor(lo * .85 / 10) * 10; k >= Math.max(80, lo * .5); k -= 10) {
    let pts = Core.shape(homeP(), o.s, k); const tri = o.s.type === 'tri', um = [...pts].reverse(), geht = p => !!Briefing.abflug(Core.sweep(Fr, d, p, S.set), f.bis); if (!geht(pts) && !(tri && geht(um))) continue;
    const u = tri ? Briefing.umlauf(Fr, d, pts, S.set, f.bis, f.ende) : null, r = u && !u.knapp && (u.art === 'klar' || u.art === 'nur') ? u.gut.uhr : null;
    if (r != null && Briefing.uhr(pts) !== r) pts = um; const a = lauf(pts, Fr, d, f); if (!a.ab || !a.b) continue;
    const frei = a.ab.bis - a.ab.von >= .5; if (frei || !o.z) { o.z = {km: k, pts, ...a}; o.u = u; o.pfeil = r; } if (frei) break;
  }
  const r = o.z ? {...o.z.b.r[0], t: Math.max(...o.z.b.r.map(e => e.t))} : o.r; o.s_ = o.s; o.sich = Briefing.sicherheit({km: o.km, alt: o.alt, r}, c, cur.terrain); o.max = o.alt ? sp(o.km, o.alt) + ' km' : `um ${km50(o.km)} km`; return o;
}
function ideen() { // Streckenideen des Tages, die mit Reserve und der höchsten Sicherheit zuerst
  const d = fieldDay(); if (!cur || d < 0) return []; const key = JSON.stringify([d, homeP(), S.set, S.off, cur.fields.map(F => F.model), Luft.da, !!air]); cur.ideen ||= {}; const st = ['hoch', 'mittel', 'gering'];
  return cur.ideen[key] ||= Core.freeFlight(cur.fields, d, homeP(), S.set).slice(0, 3).map(o => ziel(o, d)).sort((a, b) => !a.z - !b.z || st.indexOf(a.sich.stufe) - st.indexOf(b.sich.stufe) || (b.z?.km || 0) - (a.z?.km || 0));
}
function wahl() { // die Strecke, über die das Urteil spricht: eigene Aufgabe oder beste Idee
  const d = fieldDay(); if (d < 0) return null; if (ph() === 'p1' && S.mode === 'comp') {
    if (S.task.length < 2) return null; const f = fen(dayX().c), pts = S.task.map(p => [p.lat, p.lon]), a = lauf(pts, cur.fields, d, f, ohneM()); let km = 0; for (let i = 1; i < pts.length; i++) km += Core.dist(pts[i - 1], pts[i]);
    return {eigen: true, pfeil: null, z: a.ab && a.b ? {km, pts, ...a} : null, s: a.b ? Briefing.sicherheit({km, alt: cur.fields.length > 1 ? km : null, r: {...a.b.r[0], t: Math.max(...a.b.r.map(e => e.t))}}, dayX().c, cur.terrain) : {stufe: 'gering', gruende: []}};
  }
  const o = ideen()[0]; return o ? {z: o.z, pfeil: o.pfeil, s: o.sich} : null;
}
function idee(o, i, plan) { // eine Streckenidee: kurz die Aussage, Einzelheiten eingeklappt
  const mid = o.s.brg + (o.s.type === 'tri' ? 30 * o.s.dir : 0), n = NAMES[cur.fields[0].model], f = fen(dayX().c), z = o.z, pts = z ? z.pts : o.pts, r = z ? z.b.r[0] : o.r, d = fieldDay(), Fr = o.alt ? cur.fields : [cur.fields[0]], klar = ['gut', 'maessig'].includes(bild?.g) && z;
  return `<div class="route"><div class="row"><span class="dot" style="background:${RC[i]}"></span><b class="km">${plan ? `Plan ${'AB'[i]}: ` : ''}${z ? f0(z.km) + ' km' : o.max}</b>${!plan && klar && i === 0 && routes.length > 1 ? '<b>Empfehlung</b>' : ''}</div><p>${o.s.type === 'or' ? 'Zielrück' : 'Dreieck'} nach ${Briefing.richtung(mid)}${o.pfeil == null ? '' : o.pfeil ? ', im Uhrzeigersinn' : ', gegen den Uhrzeigersinn'}, über ${esc(pts.slice(1, -1).map(p => near(p)).join(' und '))}.<br>${z ? `${ab_(z.ab)}, Ankunft bis ${hm(f.bis)} Uhr. Sicherheit <b>${o.sich.stufe}</b>.` : '<b>Keine Abflugzeit mit einer Stunde Reserve,</b> auch nicht deutlich verkürzt.'}</p>`
    + `<div class="row">${routes.length > 1 ? `<button data-fokus="${i}"></button>` : ''}${planB(i, 'Als Plan speichern', !i && klar)}</div><details><summary>Einzelheiten</summary><p>${o.sich.gruende.length ? `Sicherheit ${o.sich.stufe}: ${o.sich.gruende.join(', ')}.` : 'Modelle einig, keine knappe Stelle gefunden.'}${o.alt === 0 ? ` Nur nach ${n} fliegbar, ECMWF sieht diese Strecke nicht.` : o.alt == null ? ` Nur nach ${n} gerechnet.` : ''}</p><p>Rechnerische Obergrenze ohne Reserve: ${o.max}.${z ? ` Schnellster Abflug ${hm(z.b.t0)} Uhr, Ankunft gegen ${hm(Math.max(...z.b.r.map(e => e.t)))} Uhr.` : ''}${tight(r)}${lage(r)}</p>${o.u ? rumText(o.u, Fr, d) : ''}${winde(pts, r)}</details></div>`;
}
function winde(pts, r) { const L = Briefing.schenkel(cur.fields[0], fieldDay(), pts, r?.log || []); return L.length ? `<p>Wind je Schenkel: ${L.map(q => { const w = Math.round(q.laengs); return `nach ${q.nach} ${Math.abs(w) < 5 ? 'kaum Einfluss' : `${Math.abs(w)} km/h ${w > 0 ? 'Rückenwind' : 'Gegenwind'}`}`; }).join(', ')}.</p>` : ''; }
const dayX = () => cur?.list?.find(x => x.day === S.day);
function renderDay() {
  const x = dayX(), P = cur.point, c = x.c, fremd = ['arome', 'ecmwf', 'gfs'].filter(m => x.st[m] && !(P.eigen || []).includes(m)).map(m => NAMES[m]); $('eigenT').textContent = `Das Steigen ist unsere Schätzung aus Thermikhöhe und Wärmestrom.${fremd.length ? ` ${fremd.join(' und ')} ${fremd.length > 1 ? 'haben' : 'hat'} hier keinen eigenen Wärmestrom und ${fremd.length > 1 ? 'übernehmen' : 'übernimmt'} das Verhältnis zur Strahlung aus ICON, ${fremd.length > 1 ? 'sind' : 'ist'} beim Steigen also nicht unabhängig.` : ''}`; $('secDay').hidden = false;
  $('dTitle').textContent = datum(x.day);
  $('dSub').textContent = c.ok ? `Stärkste Stunde ab ${c.peak} Uhr, Arbeitshöhe bis ${f0(c.top)} m, Wind in der Höhe um ${f0(c.ws)} km/h. ${c.n} ${c.n === 1 ? 'Modellfamilie' : fern() ? 'Modelle' : 'unabhängige Modellfamilien'}, Einigkeit ${agree(c)}. ${relia(c)}` : `Keine nutzbare Thermik in der Mehrheit der Modelle. Wind in der Höhe um ${f0(c.ws)} km/h.`;
  const w = []; if (c.ws > 35 && !fern()) w.push(`Zum starken Höhenwind, Vergleich NRW: An 25 solchen Wochenendtagen 2025 und 2026 lag die Tagesbestweite an 16 bei höchstens rund 300 km und an 5 ab 500 km.`); if (c.gust > 45) w.push(`Böen bis ${f0(c.gust)} km/h am Boden, Start und Landung prüfen.`); if (c.rain > 1) w.push(`Regen möglich (Median ${f1(c.rain)} mm zwischen 9 und 19 Uhr).`); if (c.cape > 500) w.push(`Hohe Labilität (CAPE ${f0(c.cape)} J/kg): Überentwicklung und Gewitter möglich.`);
  $('warns').innerHTML = w.map(t => `<p class="warn">${esc(t)}</p>`).join('');
  $('mods').innerHTML = Object.keys(NAMES).filter(m => x.st[m]).map(m => { const s = x.st[m]; return `<tr><td><span class="dot" style="background:${COL[m]}"></span>${NAMES[m]}</td><td>${s.hours ? s.from + '–' + s.to : 'keins'}</td><td>${s.hours ? f1(s.best) : '–'}</td><td>${s.hours ? f0(s.top) : '–'}</td><td><b>${f0(s.km)}</b></td></tr>`; }).join('');
  $('einig').innerHTML = einig(x) + tipps(x); chart(x, P);
}
function chart(x, P) {
  const W = $('chart').clientWidth || 640, H = 340, L = 46, R = 26, T = 14, B = 64, hs = P.nh, X = h => L + (h - P.h0) / (hs - 1) * (W - L - R);
  const mods = Object.keys(x.st), i0 = x.d * hs, zmax = Math.max(1500, ...mods.flatMap(m => P.models[m].top.slice(i0, i0 + hs).map((t, h) => P.models[m].climb[i0 + h] > 0 ? t : 0))) * 1.08, Y = z => T + (1 - z / zmax) * (H - T - B);
  let s = ''; for (let z = 0; z <= zmax; z += 500) s += `<line x1="${L}" x2="${W - R}" y1="${Y(z)}" y2="${Y(z)}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(z) + 4}" text-anchor="end">${z}</text>`;
  const cw = (W - L - R) / (hs - 1);
  for (let h = 0; h < hs; h++) { const hr = P.h0 + h, v = Core.median(x.c.fams.map(m => P.models[m].climb[i0 + h] ?? 0)), a = Math.min(1, v / 3);
    s += `<rect x="${X(hr) - cw / 2 + 1}" y="${H - B + 24}" width="${cw - 2}" height="22" rx="3" fill="var(--red)" fill-opacity="${a}" stroke="var(--line)"/>`;
    if (W > 560 && v >= .1) s += `<text x="${X(hr)}" y="${H - B + 40}" text-anchor="middle" style="fill:var(--ink)">${f1(v)}</text>`; if (h % (W > 480 ? 1 : 2) === 0) s += `<text x="${X(hr)}" y="${H - B + 17}" text-anchor="middle">${hr}</text>`; }
  s += `<text x="${L}" y="${H - 3}">Mittleres Steigen in m/s (Median der Modellfamilien)</text>`;
  const line = (pts, c, w) => { let d = '', on = false; for (const [h, z] of pts) { if (z == null) { on = false; continue; } d += `${on ? 'L' : 'M'}${X(h).toFixed(1)} ${Y(z).toFixed(1)}`; on = true; } return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`; };
  let any = false; for (const m of mods) { const M = P.models[m], pts = []; for (let h = 0; h < hs; h++) { const ok = M.climb[i0 + h] > 0; any ||= ok; pts.push([P.h0 + h, ok ? M.top[i0 + h] : null]); } s += line(pts, COL[m], 2.5); }
  if (!any) s += `<text x="${(W + L) / 2}" y="${(H - B) / 2}" text-anchor="middle" style="font-size:17px">${W > 480 ? 'Kein Modell zeigt steigende Luft über dem Eigensinken' : 'Keine nutzbare Thermik'}</text>`;
  else s += `<text x="${L + 6}" y="${T + 10}">Arbeitshöhe in m über NN</text>`;
  $('chart').setAttribute('viewBox', `0 0 ${W} ${H}`); $('chart').innerHTML = s;
}
function naechste(p, n = 1, bekannt = false, weit = 18) { // Punkte zum Ansteuern: geladene Wendepunkte, Flugplätze, Orte. Geladene zählen am meisten, große Orte mehr als kleine, mit bekannt noch deutlicher
  const L = [], add = (o, plus) => { if (Math.abs(o.lat - p[0]) > weit / 100) return; const km = Core.dist(p, [o.lat, o.lon]); if (km <= weit) L.push({...o, km, rang: km - plus}); };
  for (const q of cupPts) add({name: q.name, lat: q.lat, lon: q.lon, art: 'Wendepunkt'}, 12);
  for (const a of air || []) if (/\p{L}{2}/u.test(a[1])) add({name: Grund.kurz(a[1]) + (a[0] ? ` (${a[0]})` : ''), lat: a[4], lon: a[5], art: 'Flugplatz'}, a[0] ? 4 : 0);
  for (const [name, la, lo, pop] of Grund.daten(geb_())?.orte || []) add({name, lat: la / 1000, lon: lo / 1000, art: 'Ort'}, Math.log10(Math.max(1, pop)) * (bekannt ? 6 : 2.5) - (bekannt ? 15 : 4));
  return L.sort((a, b) => a.rang - b.rang).slice(0, n);
}
const near = (p, bei) => { const q = naechste(p, 1, true)[0] || fern() && naechste(p, 1, true, 60)[0]; return q ? q.km > 18 ? `${f0(q.km)} km von ${q.name}` : (bei && q.km > 3 ? 'bei ' : '') + q.name : grad(p[0], p[1]); };
const homeP = () => S.live || !cur ? [S.place.lat, S.place.lon] : [cur.point.lat, cur.point.lon];
const fieldDay = () => cur?.fields[0]?.days.indexOf(S.day) ?? -1;
const srcs = () => cur ? cur.fields.map(F => NAMES[F.model]).join(' und ') : 'ICON und ECMWF', forced = () => cur?.forced ? ' Strecken gibt es nur nach ICON und ECMWF, deshalb gelten hier diese beiden trotz deiner Auswahl.' : '';
function renderRoutes() {
  const p = ph(); if (p === 'wb') return wettb(); if (p !== 'p1' && p !== 'p2' && p !== 'p0') { routes = []; return; } // nur dort sind Karte und Ideen sichtbar
  const plan = p === 'p2', comp = p === 'p1' && S.mode === 'comp', d = fieldDay(), home = homeP(), X = cur && dayX(), fe = X && fen(X.c);
  $('mFree').setAttribute('aria-pressed', !comp); $('mComp').setAttribute('aria-pressed', comp); for (const b of [$('mFree'), $('mComp')]) b.className = '';
  $('comp').hidden = !comp; routes = []; $('rTitle').textContent = cur && d < 0 ? 'Karte folgt' : comp ? 'Deine Aufgabe' : p === 'p0' ? (plan_() ? 'Deine Strecke auf der Karte' : 'Karte des Tages') : ['schwach', 'offen'].includes(bild?.g) && cur ? (bild.g === 'offen' ? 'Vorläufige Ideen' : 'Falls du trotzdem planst') : plan ? 'Plan A und Plan B' : 'Welche Strecke'; $('hour').value = S.hour; $('hLab').textContent = `Steigen um ${S.hour} Uhr (nach ${cur?.fields[0] ? NAMES[cur.fields[0].model] : 'ICON'})`;
  let h = ''; const none = !cur ? 'Für diesen Platz liegen noch keine Streckendaten vor.' : d < 0 ? 'Streckendaten reichen nur fünf Tage voraus. Für diesen Tag gibt es nur den Modellvergleich.' : '';
  if (p === 'p0') {
    const q = none ? null : planStand(); $('rSub').textContent = none ? '' : `Steigen nach der aktuellsten geladenen Prognose${S.live ? ` (berechnet ${uhrT(cur.point.generated)})` : ''}${q ? ', dazu deine geplante Strecke' : ''}.`;
    if (none) h = `<p>${none}</p>`;
    else if (!q) h = '<p>Kein Plan gespeichert. In der Ansicht „Vorabend“ speicherst du eine Streckenidee oder deine eigene Aufgabe als Plan. Hier siehst du sie dann auf der Karte und erfährst nach der nächsten Rechnung, ob sie noch passt.</p><p><button data-vor>Zum Vorabend</button></p>';
    else {
      const sc = x => Math.min(...x.r.map(r => r.v)), ok = q.sw.filter(x => x.r.every(r => r.ok)), rz = q.f ? ok.filter(x => x.r.every(r => r.t <= q.f.bis)) : [], b = (rz.length ? rz : ok).sort((a, c) => sc(c) - sc(a))[0], r = b ? b.r[0] : [...q.sw].sort((a, c) => c.r[0].km - a.r[0].km)[0]?.r[0];
      routes = [{pts: q.q.pts, pfeil: null, t0: b?.t0, r}];
      h = `<div class="route"><b class="km">${f0(q.q.km)} km</b><p><b>${esc(q.q.namen.join(' – '))}</b></p><p>${b ? `Schnellster Abflug ${rz.length ? mitR() : 'ohne die eingestellte Reserve'}: ${hm(b.t0)} Uhr, Ankunft gegen ${hm(Math.max(...b.r.map(e => e.t)))} Uhr, ${f0(sc(b))} km/h.` : 'Nach der geladenen Prognose ist die Strecke in keinem Zeitfenster zu schaffen.'}${q.v.abf ? ` ${ab_(q.v.abf)}, Ankunft bis ${hm(q.f.bis)} Uhr.` : ''}${b ? tight(r) : ''}${b ? lage(r) : ''}</p>${b ? winde(q.q.pts, r) : ''}<p class="sm mut">Gespeichert ${uhrT(q.q.am)}.</p><p><button data-planweg>Plan löschen</button></p></div>`;
    }
  } else if (comp) {
    $('rSub').textContent = `Abflug alle 30 Minuten durchgerechnet, mit ${srcs()}. Der erste Punkt ist der Abflug, der letzte das Ziel.${forced()}`;
    $('tps').innerHTML = S.task.map((p, i) => `<div class="tp"><span>${esc(p.name)}</span><button data-up="${i}" aria-label="${esc(p.name)} nach oben" ${i ? '' : 'disabled'}>↑</button><button data-rm="${i}" aria-label="${esc(p.name)} entfernen">×</button></div>`).join('') || `<p>Noch keine Aufgabe. Füge Abflug, Wendepunkte und Ziel hinzu oder lade die CUP-Datei des Wettbewerbs.</p>`;
    if (none) h = `<p>${none}</p>`;
    else if (S.task.length > 1) {
      const pts = S.task.map(p => [p.lat, p.lon]); let km = 0; for (let i = 1; i < pts.length; i++) km += Core.dist(pts[i - 1], pts[i]);
      const sw = Core.sweep(cur.fields, d, pts, ohneM()), ok = sw.filter(x => x.r.every(r => r.ok)), sc = x => Math.min(...x.r.map(r => r.v)), b = ok.sort((p, q) => sc(q) - sc(p))[0], vm = Math.max(1, ...sw.map(x => x.r[0].ok ? sc(x) : 0));
      const far = sw.some(x => x.r[0].why === 'außerhalb der Daten');
      h = `<p><b>${f0(km)} km.</b> ${b ? `Bester Abflug ${hm(b.t0)} Uhr: ${f0(sc(b))} km/h, Ankunft gegen ${hm(Math.max(...b.r.map(r => r.t)))} Uhr. Schwächste Stelle ${f1(b.r[0].minC)} m/s bei Kilometer ${f0(b.r[0].minAt)}.${tight(b.r[0])}${rahmen(sw, fe)}${winde(pts, b.r[0]).replace(/<\/?p>/g, ' ')}${lage(b.r[0])}` : sw.some(x => x.r[0].why === 'Luftraum') ? 'Die Aufgabe scheitert am Luftraum: ' + sperre(sw.map(x => x.r[0]).filter(x => x.why === 'Luftraum').sort((p, q) => q.km - p.km)[0]) : far ? 'Die Aufgabe reicht über das 300-km-Feld um den Platz hinaus. Wähle einen Platz näher an der Aufgabe.' : sw.some(x => /Gelände|Landeplatz/.test(x.r[0].why || '')) ? 'Die Aufgabe scheitert am Gelände: ' + whyAt(sw.map(x => x.r[0]).filter(x => /Gelände|Landeplatz/.test(x.why || '')).sort((p, q) => q.km - p.km)[0]) : `In keinem Zeitfenster ist die Aufgabe nach ${srcs()} zu schaffen.`}</p>`
        + sw.map(x => { const o = x.r.every(r => r.ok), p = Math.min(...x.r.map(r => r.km)) / km; return `<div class="sw"><span>${hm(x.t0)}</span><span class="t"><i style="width:${o ? 100 * sc(x) / vm : 100 * p}%;background:${o ? 'var(--red)' : 'var(--mut)'}"></i></span><span class="sm">${o ? f0(sc(x)) + ' km/h' : p < .01 ? 'kein Start' : 'Ende bei ' + f0(p * km) + ' km'}</span></div>`; }).join('');
      h += planB(-1, 'Diese Aufgabe als Plan speichern');
      const u = fe && Briefing.umlauf(cur.fields, d, pts, ohneM(), fe.bis, fe.ende); if (u) h = h.replace(/(<div class="sw">)/, () => rumText(u, cur.fields, d) + '<div class="sw">');
      routes = [{pts, pfeil: u && (u.art === 'klar' || u.art === 'nur') ? u.gut.uhr : null, t0: b?.t0, r: b ? b.r[0] : [...sw].sort((p, q) => q.r[0].km - p.r[0].km)[0].r[0]}];
    }
  } else {
    $('rSub').textContent = `${S.set.res ? `Jede Strecke lässt am Ende ${resA()} Thermik als Reserve` : 'Die Strecken nutzen die Thermik bis zum Ende, ohne Reserve'}, gerechnet mit ${srcs()}. Lufträume ${fern() ? 'fehlen für Namibia' : !Luft.da ? 'fehlen, bitte ./start.command --luftraum ausführen' : S.set.air ? 'sind eingerechnet' : 'sind nicht eingerechnet'}.${forced()}`;
    if (none) h = `<p>${none}</p>`;
    else {
      const I = ideen(); routes = I.slice(0, plan ? 2 : 3).map(o => o.z ? {...o, pts: o.z.pts, r: o.z.b.r[0], t0: o.z.b.t0} : o);
      h = routes.map((o, i) => idee(I[i], i, plan)).join('') || '<p>An diesem Tag trägt keine Strecke ab 40 km. Die Karte zeigt, ob es im Umkreis besser aussieht.</p>'; if (plan && routes.length === 1) h += '<p>Eine zweite Idee in eine andere Richtung findet die Rechnung nicht.</p>';
    }
  }
  const fk = JSON.stringify(routes.map(o => o.pts)); if (fk !== fokusZu) { fokus = null; fokusZu = fk; }
  const mv = Math.max(0, ...routes.map(o => o.r?.mon || 0)), mt = cur && S.day ? new Date(S.day).toLocaleDateString('de-DE', {month: 'long'}) : ''; if (h && mv > 0) h = `<p class="hin"><b>In den Bergen rechnet die App mit einem festen Monatswert, nicht mit dem Tageswetter.</b> Er gilt auf bis zu ${f0(mv)} km der gezeigten Strecken und ist an guten und schlechten Tagen im ${mt} gleich. Er stammt von den weitesten Flügen des Tages in der Provence, für andere Gebirge ist er nicht geprüft. <button data-mtn>Mit der Thermik rechnen</button></p>` + h;
  $('routes').innerHTML = h; fokusB(); map(home, d); profile();
}
const rahmen = (sw, f) => { if (!f) return ''; const a = Briefing.abflug(sw, f.bis); return a ? ` Mit Ankunft bis ${hm(f.bis)} Uhr: ${ab_(a)}.` : ` Mit keiner Abflugzeit klappt die Ankunft bis ${hm(f.bis)} Uhr.`; };
const whyAt = r => `${r.why} bei Kilometer ${f0(r.km)}.`;
const tight = r => r.gap < 600 ? ` Engste Stelle: nur ${f0(r.gap)} m Reserve bei Kilometer ${f0(r.gapAt)} (${/Landeplatz/.test(r.gapWhy) ? 'Gleitweg zum Landeplatz' : 'Gelände'}).` : '';
const boden = (la, lo) => { const T = cur?.terrain, c = T ? Core.cell(T, la, lo) : -1; return c < 0 ? 0 : T.mid[c] * 20; };
const ART = {A: 'Klasse A', B: 'Klasse B', C: 'Klasse C', D: 'Klasse D', CTR: 'Kontrollzone', R: 'Beschränkungsgebiet', P: 'Verbotsgebiet', T: 'zeitweilig reserviert', TMZ: 'Transponderzone', RMZ: 'Funkzone', Q: 'Gefahrengebiet', ATZ: 'Platzzone'};
const sperrtHier = (p, wd) => Luft.query(p[0], p[1], boden(p[0], p[1])).filter(x => Luft.sperrt(x.a, wd, S.set));
const sperre = r => `${[...new Set(sperrtHier(r.at, Luft.wtag(S.day)).map(x => `${esc(x.a.n)} (${ART[x.a.k]})`))].slice(0, 2).join(', ') || 'keine Lücke in 9 km Umkreis'} bei Kilometer ${f0(r.km)}.`;
function lage(r) { // Was auf der Strecke an Lufträumen und Landewiesen zu beachten ist
  if (!r?.log.length) return ''; const wd = Luft.wtag(S.day), H = new Map(), W = new Set(); let tief = null, km = 0, last = 0;
  for (const q of r.log) {
    if (S.set.air && q[3] < q[8] - 10) { km += q[0] - last; if (!tief || q[3] < tief[3]) tief = q; } last = q[0]; if (q[10]) W.add(q[10]);
    for (const {a, lim} of Luft.query(q[6], q[7], boden(q[6], q[7]))) if (a.k !== 'ATZ' && !(S.set.air && Luft.sperrt(a, wd, S.set)) && lim[0] < q[9] && lim[1] > q[9] - 500) { const k = a.n.replace(/ .*(NOTAM|MON|MO-FR).*/, '') + '|' + a.k; if (!H.has(k)) H.set(k, a); }
  }
  let o = ''; if (tief) { const g = sperrtHier([tief[6], tief[7]], wd).filter(x => x.lim[0] >= tief[3])[0]; o += ` Rund ${f0(km)} km unter Luftraum, am tiefsten ${f0(Math.floor(tief[3] / 10) * 10)} m bei Kilometer ${f0(tief[0])}${g ? ` (${esc(g.a.n)}, ${ART[g.a.k]})` : ''}.`; }
  let t = ''; if (H.size) t += `<details><summary>${H.size} ${H.size === 1 ? 'Gebiet' : 'Gebiete'} auf dem Weg vor dem Flug prüfen</summary><p class="sm">${[...H.values()].map(a => `${esc(a.n)} (${ART[a.k]}${a.w === 0 ? ', nur wenn aktiviert' : a.w !== 127 && !(a.w >> wd & 1) ? ', an diesem Wochentag laut Name nicht aktiv' : ''})`).join(', ')}</p></details>`;
  if (W.size) t += `<p class="sm">Ohne Landewiesen nicht im Gleitbereich eines Flugplatzes. Nötig: ${[...W].map(w => `${esc(w.name)} (Kat ${esc(w.kat)}, ${w.jahr || 'ohne Prüfjahr'})`).join(', ')}.</p>`;
  return o + '</p>' + t + '<p hidden>';
}
function profile() { // Seitenansicht der ersten Strecke: Gelände, nötige Höhe, Thermikobergrenze
  const el = $('prof'), L = routes[fokus ?? 0]?.r?.log || []; $('profW').hidden = L.length < 5; if (L.length < 5) return;
  const W = el.clientWidth || 600, H = 210, l = 46, b = 24, km = L.at(-1)[0], zm = Math.max(...L.map(q => Math.max(q[3], q[4]))) * 1.1, X = k => l + k / km * (W - l - 12), Y = z => 8 + (1 - z / zm) * (H - 8 - b);
  const P = i => L.map((q, j) => `${j ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(Math.min(zm, q[i])).toFixed(1)}`).join(''); let s = '', st = zm > 3000 ? 1000 : 500;
  for (let z = 0; z < zm; z += st) s += `<line x1="${l}" x2="${W - 12}" y1="${Y(z)}" y2="${Y(z)}" stroke="var(--line)"/><text x="${l - 6}" y="${Y(z) + 4}" text-anchor="end">${z}</text>`;
  for (let k = 0; k < km; k += km > 400 ? 100 : 50) s += `<text x="${X(k)}" y="${H - 6}" text-anchor="middle">${k ? k : 'km'}</text>`;
  s += `<path d="${P(4)}L${X(km)} ${Y(0)}L${X(L[0][0])} ${Y(0)}Z" fill="var(--mut)" fill-opacity=".45"/><path d="${P(5)}" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 4"/><path d="${P(3)}" fill="none" stroke="var(--red)" stroke-width="2.5"/>`;
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.innerHTML = s;
}
let deckKey = '', deckUrl = '';
function deckel(T, top) { // kräftig: unter dem Luftraum bleibt weniger als die Mindesthöhe; schwach: Luftraum unter der Thermikobergrenze
  const G = S.day && Luft.grid(T, S.day, S.set); if (!G) return ''; top = Math.round(top / 100) * 100; const key = [T.la0, T.lo0, S.day, S.set.air, S.set.xpdr, S.set.band, top, wbLk].join(); if (key === deckKey) return deckUrl;
  const n = G.n, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), I = g.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const id = G.id[j * n + i]; if (!id) continue; const f = G.f[id], z = T.mid[(j / 3 | 0) * T.n + (i / 3 | 0)] * 20, h = f[0] ? 0 : f[1]; if (h >= top) continue; const k = ((n - 1 - j) * n + i) * 4; I.data[k] = 214; I.data[k + 1] = 20; I.data[k + 2] = 110; I.data[k + 3] = h - z < S.set.band ? 135 : 48; }
  g.putImageData(I, 0, 0); deckKey = key; return deckUrl = c.toDataURL();
}
let fokus = null; // Nummer der einzeln gezeigten Strecke
let kart = null; // Umrechnung der Karte für Klicks
let shadeKey = null, shadeUrl = '';
function shade(T) { // Schummerung aus den 3-km-Zellen, Licht von Nordwesten
  if (!T) return ''; if (shadeKey === T) return shadeUrl; const n = T.n, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), I = g.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = (y, x) => T.mid[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))] * 20, s = (h(j - 1, i + 1) - h(j + 1, i - 1)) / 900, k = ((n - 1 - j) * n + i) * 4; const v = Math.max(-1, Math.min(1, s)), d = v > 0 ? 0 : 255; I.data[k] = I.data[k + 1] = I.data[k + 2] = d; I.data[k + 3] = Math.abs(v) * 150; }
  g.putImageData(I, 0, 0); shadeKey = T; return shadeUrl = c.toDataURL();
}
const REIHUNG = false; // die Windregel für Reihungen hat an geflogenen Strecken versagt, deshalb bleibt der Hinweis aus
let ebene = ''; const rueckT = () => !S.live && !!DEMOS[S.demo]?.tag, bodenF = () => S.day ? Boden.feuchte(S.day, rueckT()) : null;
$('ebene').onchange = e => { ebene = e.target.value; map(homeP(), fieldDay()); };
function map(home, d) {
  const el = $('map'), F = cur?.fields[0]; if (!F || d < 0) { el.innerHTML = ''; Karte.leer(el); return; }
  const Q = (fokus == null ? routes : [routes[fokus]]).flatMap(o => [...o.pts, ...(o.r?.log || []).map(q => [q[6], q[7]]), ...(o.zonen || []).flatMap(u => u.p)]), A = routes.flatMap(o => o.pts), n = F.n, fa0 = F.lats[0], fa1 = F.lats[n - 1], fo0 = F.lons[0], fo1 = F.lons[n - 1]; // Wetterfeld
  const rand = (k, a, b, s) => { const v = A.map(p => p[k]), u = Math.min(a, ...v), o = Math.max(b, ...v); return [u < a ? u - s : a, o > b ? o + s : b]; }, [la0, la1] = rand(0, fa0, fa1, .15), [lo0, lo1] = rand(1, fo0, fo1, .22); // Karte reicht so weit wie die Strecken, auch über den Feldrand
  const W = 600, kx = (lo1 - lo0) * 111.2 * Math.cos((la0 + la1) / 2 * Math.PI / 180), ky = (la1 - la0) * 111.2, H = Math.round(W * ky / kx), X = o => (o - lo0) / (lo1 - lo0) * W, Y = a => (1 - (a - la0) / (la1 - la0)) * H; let s = '', K = 30, any = 0; const fw = (X(fo1) - X(fo0)) / K, fh = (Y(fa0) - Y(fa1)) / K;
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const w = Core.at(F, d, S.hour, fa0 + (fa1 - fa0) * (j + .5) / K, fo0 + (fo1 - fo0) * (i + .5) / K); if (!w) continue; const c = w[0]; any = Math.max(any, c); s += `<rect x="${X(fo0) + i * fw}" y="${Y(fa1) + (K - 1 - j) * fh}" width="${fw}" height="${fh}" shape-rendering="crispEdges" fill="var(--sky)" fill-opacity="${Math.min(.9, c / 2.5).toFixed(2)}"/>`; }
  const eb = ebene && Boden.bild(ebene, bodenF()); if (eb) s = `<image href="${eb.url}" x="${X(eb.lo0)}" y="${Y(eb.la1)}" width="${X(eb.lo1) - X(eb.lo0)}" height="${Y(eb.la0) - Y(eb.la1)}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`; $('hBox').hidden = !!eb;
  s = `<rect width="${W}" height="${H}" fill="var(--bg)"/>` + s;
  let reih = 0; if (REIHUNG && !eb) for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const la = fa0 + (fa1 - fa0) * (j + .5) / 14, lo = fo0 + (fo1 - fo0) * (i + .5) / 14, q = W_.reihung(Core.at(F, d, S.hour, la, lo)); if (!q) continue; reih++; const x = X(lo), y = Y(la), a = q[1] * Math.PI / 180, dx = Math.sin(a) * 13, dy = -Math.cos(a) * 13; s += [-5, 5].map(v => `<path d="M${(x - dx - dy / 13 * v).toFixed(1)} ${(y - dy + dx / 13 * v).toFixed(1)}l${(2 * dx).toFixed(1)} ${(2 * dy).toFixed(1)}" stroke="var(--ink)" data-w="1.6" fill="none" opacity=".75"/>`).join(''); }
  const HX = ph() === 'wb' || S.mode === 'comp' && ph() === 'p1' ? [] : [home], G = cur.terrain, sh = shade(G); if (sh) s += `<image href="${sh}" x="${X(G.lo0)}" y="${Y(G.la1)}" width="${X(G.lo1) - X(G.lo0)}" height="${Y(G.la0) - Y(G.la1)}" preserveAspectRatio="none"/>`;
  s += Grund.linien(geb_(), {la0, la1, lo0, lo1}, X, Y); const frei = [];
  const top = Math.max(1500, dayX()?.c.top || 0), dk = deckel(G, top); if (dk) s += `<image href="${dk}" x="${X(G.lo0)}" y="${Y(G.la1)}" width="${X(G.lo1) - X(G.lo0)}" height="${Y(G.la0) - Y(G.la1)}" preserveAspectRatio="none"/>`;
  for (const w of S.set.lw ? Luft.wiesen(S.set.lw) : []) if (w.lat > la0 && w.lat < la1 && w.lon > lo0 && w.lon < lo1) s += `<circle cx="${X(w.lon).toFixed(1)}" cy="${Y(w.lat).toFixed(1)}" data-r="2.4" fill="${w.kat === 'A' ? 'light-dark(#0b7a3b,#5fdc8f)' : 'light-dark(#a86a00,#e8b04c)'}" stroke="var(--bg)" stroke-width=".6"/>`;
  kart = {W, H, la0, la1, lo0, lo1}; $('mapLeg').textContent = [eb && (ebene === 'boden' ? `Bodenfeuchte vom ${datum(bodenF().tag)}: braun trocken, blau nass, ohne Farbe mittel. Nur Deutschland. Quelle: ${bodenF().quelle}.` : `Grün: Wald, je kräftiger, desto mehr. Blau: Gewässer und Feuchtgebiete. Quelle: ${Boden.quelle}.`), ebene && !eb && 'Für diese Ebene fehlen Daten, gezeigt wird das Steigen.', reih && 'Doppelstriche: Reihungen möglich, in Windrichtung (Näherung aus Mittelwind und Thermikhöhe).', dk && (!fern() || Luft.eigen) && `Rosa: Lufträume unter ${f0(Math.round(top / 100) * 100)} m, kräftig ohne nutzbare Höhe darunter.`, !fern() && S.set.lw && Luft.anzahlWiesen && `Punkte: Landewiesen${S.set.lw === 'AB' ? ', grün Kategorie A, orange Kategorie B' : ' Kategorie A'}.`, 'Gestrichelt: seitliches Ausweichen.', routes.some(o => o.pfeil != null) && 'Pfeile: empfohlene Umlaufrichtung.', `Stärkstes Steigen auf der ganzen Karte ${f1(any)} m/s.`, (lo1 > fo1 || lo0 < fo0 || la1 > fa1 || la0 < fa0) && 'Der leere Rand liegt außerhalb der Wetterdaten.', 'Zoomen: Knöpfe, Doppelklick oder zwei Finger, dann Karte ziehen.', 'Tippe auf die Karte für Einzelheiten.'].filter(Boolean).join(' ');
  for (const o of routes) for (const u of o.zonen || []) s += `<path d="M${u.p.map(p => `${X(p[1]).toFixed(1)} ${Y(p[0]).toFixed(1)}`).join('L')}${u.linie ? '' : 'Z'}" fill="${u.linie ? 'none' : 'var(--red)'}" fill-opacity=".16" stroke="var(--red)" data-w="${u.linie ? 4 : 1.5}"/>`;
  routes.forEach((o, i) => { s += `<g opacity="${fokus == null || fokus === i ? 1 : .18}"><path d="M${o.pts.map(p => `${X(p[1]).toFixed(1)} ${Y(p[0]).toFixed(1)}`).join('L')}" fill="none" stroke="var(--bg)" data-w="7"/><path d="M${o.pts.map(p => `${X(p[1]).toFixed(1)} ${Y(p[0]).toFixed(1)}`).join('L')}" fill="none" stroke="${RC[i]}" data-w="3.5" stroke-linejoin="round"/>`;
    const L = o.r?.log || []; if (S.set.air && L.length > 2) s += `<path d="M${L.map(q => `${X(q[7]).toFixed(1)} ${Y(q[6]).toFixed(1)}`).join('L')}" fill="none" stroke="${RC[i]}" data-w="1.5" data-dash="4 3" opacity=".85"/>`; s += '</g>'; });
  for (const o of routes) for (const q of o.schwer || []) s += `<path d="M${q.p.map(p => `${X(p[1]).toFixed(1)} ${Y(p[0]).toFixed(1)}`).join('L')}" fill="none" stroke="light-dark(#12202e,#fff)" data-w="11" stroke-linecap="round"/><path d="M${q.p.map(p => `${X(p[1]).toFixed(1)} ${Y(p[0]).toFixed(1)}`).join('L')}" fill="none" stroke="#ffc83d" data-w="7" stroke-linecap="round"/>`;
  routes.forEach((o, i) => { if (o.pfeil == null || fokus != null && fokus !== i) return; // Pfeile in der empfohlenen Umlaufrichtung
    const q = o.pts.map(p => [X(p[1]), Y(p[0])]); let a = 0; for (let k = 1; k < q.length; k++) a += q[k - 1][0] * q[k][1] - q[k][0] * q[k - 1][1]; const vor = a > 0 === o.pfeil; // Bildschirm: positive Fläche heißt im Uhrzeigersinn
    for (let k = 1; k < q.length; k++) { const [p, r] = vor ? [q[k - 1], q[k]] : [q[k], q[k - 1]], g = Math.atan2(r[1] - p[1], r[0] - p[0]) * 180 / Math.PI; s += `<g data-m="${((p[0] + r[0]) / 2).toFixed(1)} ${((p[1] + r[1]) / 2).toFixed(1)}"><path d="M-9 -8L9 0L-9 8Z" transform="rotate(${g.toFixed(0)})" fill="${RC[i]}" stroke="var(--bg)" stroke-width="2"/></g>`; } });
  s += '<g class="ort" pointer-events="none"></g>';
  routes.forEach((o, i) => { if (fokus == null ? routes.length > 1 : fokus !== i) return; // Wendepunkte mit Namen, sobald nur eine Strecke hervorgehoben ist
    const N = new Set(), xm = o.namen ? (Math.min(...o.pts.map(p => X(p[1]))) + Math.max(...o.pts.map(p => X(p[1])))) / 2 : W / 2; o.pts.forEach((p, k) => { if (HX.length && (k === 0 || k === o.pts.length - 1)) return; const x = X(p[1]), y = Y(p[0]), n = o.namen?.[k] ?? (S.mode === 'comp' && ph() === 'p1' ? S.task[k]?.name : near(p, true)); if (N.has(n)) return; N.add(n); { const w = String(n).length * 7.8 + 14; frei.push(x > xm ? [x, y, -w, -24, 8, 8] : [x, y, -8, -24, w, 8]); } s += `<g data-m="${x.toFixed(1)} ${y.toFixed(1)}"><circle r="5" fill="${RC[i]}" stroke="var(--bg)" stroke-width="2"/><text x="${x > xm ? -10 : 10}" y="${o.namen && k && k === o.pts.length - 1 && Core.dist(p, o.pts[0]) < 25 ? 20 : -8}" text-anchor="${x > xm ? 'end' : 'start'}" style="fill:var(--ink);font-size:15px;font-weight:600">${esc(n)}</text></g>`; }); });
  for (const p of HX) { frei.push([X(p[1]), Y(p[0]), -9, -9, 9, 9]); s += `<g data-m="${X(p[1])} ${Y(p[0])}"><circle r="7" fill="var(--ink)" stroke="var(--bg)" stroke-width="3"/></g>`; }
  const xs = Q.map(p => X(p[1])), ys = Q.map(p => Y(p[0]));
  el.innerHTML = s; Karte.setze(el, {W, H, kx, ky, key: JSON.stringify([la0, lo0, fokus, routes.map(o => o.pts)]), gebiet: geb_(), geo: {la0, la1, lo0, lo1}, kand: Grund.kandidaten(geb_(), {la0, la1, lo0, lo1}, air), frei, fit: Q.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null});
}
function planNimm(i, b) {
  const q = i < 0 ? S.task.map(p => [p.lat, p.lon]) : routes[i].pts; let km = 0; for (let j = 1; j < q.length; j++) km += Core.dist(q[j - 1], q[j]);
  const heim = S.live ? S.place.name : cur.point.name, namen = i < 0 ? S.task.map(p => p.name) : q.map((p, j) => j === 0 || j === q.length - 1 ? heim : near(p));
  plaene[planKey()] = {pts: q, ...(i < 0 ? {eigen: 1} : {}), namen, km, am: Date.now() / 1000, gen: cur.point.generated || 0, sig: planSig(), v: planWerte(q, i < 0).v}; const ok = planSave();
  for (const m of $('routes').querySelectorAll('[data-planmsg]')) m.textContent = ''; b.parentNode.querySelector('[data-planmsg]').textContent = ok ? `Gespeichert für ${tag(dayX())} Du findest den Plan unter „Am Flugtag früh“.` : 'Der Browser konnte den Plan nicht dauerhaft speichern.';
  const msg = b.parentNode.querySelector('[data-planmsg]'); fbPlan(plaene[planKey()]).then(g => { if (g != null) msg.textContent += g ? ' Die Prognose steht im Flugbuch.' : ` Ins Flugbuch kam sie nicht: ${fbF}`; });
}
$('routes').onclick = e => { if (e.target.closest('[data-mtn]')) { S.set.mtn = 0; vals(); return load(); } const pb = e.target.closest('[data-plan]'); if (pb) return planNimm(+pb.dataset.plan, pb); if (e.target.closest('[data-planweg]')) { delete plaene[planKey()]; planSave(); cur.plan = null; return show(); } if (e.target.closest('[data-vor]')) { S.ph = 'p1'; show(); return $('phases').scrollIntoView({block: 'start'}); }
  const b = e.target.closest('[data-fokus]'); if (!b) return; const i = +b.dataset.fokus; fokus = fokus === i ? null : i; fokusB(); map(homeP(), fieldDay()); profile(); if (innerWidth <= 900) $('map').parentNode.scrollIntoView({block: 'start'}); };
let punktL = [];
function punkte(p) { punktL = naechste(p, 5); return punktL.length ? `<h3>Als Wendepunkt nehmen</h3><div class="list">${punktL.map((q, i) => `<button data-tp="${i}">${esc(q.name)} <small class="mut">${q.art}, ${f0(q.km)} km neben der Stelle</small></button>`).join('')}</div><p class="sm mut" id="tpI"></p>` : ''; }
$('spot').onclick = e => { const b = e.target.closest('[data-tp]'); if (!b) return; const {name, lat, lon} = punktL[b.dataset.tp], h = {name: S.live ? S.place.name : cur.point.name, lat: homeP()[0], lon: homeP()[1]}, T = S.task, zu = T.length > 1 && Core.dist([T[0].lat, T[0].lon], [T.at(-1).lat, T.at(-1).lon]) < 1;
  if (!T.length || Core.dist(homeP(), [T[0].lat, T[0].lon]) > 1) S.task = [h, {name, lat, lon}, h]; else T.splice(zu ? T.length - 1 : T.length, 0, {name, lat, lon}); save(); if (S.mode === 'comp') show();
  $('tpI').textContent = `Eigene Aufgabe: ${S.task.map(q => q.name).join(' – ')}. ${S.mode === 'comp' ? '' : 'Du findest sie oben unter „Eigene Aufgabe“.'}`; };
$('map').onclick = e => { // Lufträume und Landewiesen an der getippten Stelle
  if (!kart || !cur) return; const [a, b] = Karte.punkt($('map'), e), K = kart, lo = K.lo0 + a * (K.lo1 - K.lo0), la = K.la1 - b * (K.la1 - K.la0), wd = Luft.wtag(S.day);
  const A = Luft.query(la, lo, boden(la, lo)), m = z => z <= 0 ? 'Boden' : f0(z) + ' m', W = S.set.lw ? Luft.wiesen(S.set.lw).map(w => [Core.dist([la, lo], [w.lat, w.lon]), w]).filter(x => x[0] < 15).sort((p, q) => p[0] - q[0]).slice(0, 5) : [];
  $('spot').innerHTML = `<p><b>${grad(la, lo)}</b>, Gelände um ${f0(boden(la, lo))} m</p>` + (ph() === 'p1' ? punkte([la, lo]) : '') + (A.length ? `<table><thead><tr><th>Luftraum</th><th>Art</th><th>Von</th><th>Bis</th><th>Strecke</th></tr></thead><tbody>${A.map(({a, lim}) => `<tr><td>${esc(a.n)}</td><td>${ART[a.k]}</td><td>${m(lim[0])}</td><td>${lim[1] > 9000 ? 'über 9.000 m' : m(lim[1])}</td><td>${Luft.sperrt(a, wd, S.set) ? 'meidet' : 'nur Hinweis'}</td></tr>`).join('')}</tbody></table>` : `<p>${fern() ? 'Für Namibia sind keine Lufträume erfasst.' : Luft.da ? 'Kein erfasster Luftraum an dieser Stelle.' : 'Luftraumdaten fehlen.'}</p>`)
    + (W.length ? `<table><thead><tr><th>Landewiese</th><th>Entfernung</th><th>Bahn</th><th>Geprüft</th></tr></thead><tbody>${W.map(([d, w]) => `<tr><td>${esc(w.name)} (Kat ${esc(w.kat)})<br><small class="mut">${esc(w.desc)}</small></td><td>${f0(d)} km</td><td>${w.len ? f0(w.len) + ' m' : '–'}${w.dir != null ? `, ${String(w.dir).padStart(3, '0')}°` : ''}</td><td>${w.jahr || '–'}</td></tr>`).join('')}</tbody></table>` : '');
};
/* Platz- und Wendepunktsuche */
let pick = null;
async function open(title, cb) { pick = cb; $('dlgT').textContent = title; $('q').value = ''; $('dlg').showModal(); hits(); if (!air) { await airReady; hits(); } }
function hits() {
  const q = $('q').value.trim(), m = q.match(/^(-?\d+(?:\.\d+)?)[ ,;]+(-?\d+(?:\.\d+)?)$/), L = []; const N = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), t = N(q);
  if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) L.push({name: `${m[1]}, ${m[2]}`, lat: +m[1], lon: +m[2]});
  else if (!t) L.push(...S.places); else {
    L.push(...cupPts.filter(p => N(p.name).includes(t)).slice(0, 20)); const r = [];
    for (const a of air || []) { const c = N(a[0]), n = N(a[1] + ' ' + a[2]); const s = c === t ? 0 : n.startsWith(t) ? 1 : c.startsWith(t) ? 2 : n.includes(t) ? 3 : 9; if (s < 9) r.push([s, a]); }
    if (t.length > 2) for (const [name, la, lo, pop] of Grund.daten(geb_())?.orte || []) { const n = N(name), s = n === t ? 0 : n.startsWith(t) ? 1.5 : 9; if (s < 9) r.push([s + .4 - Math.log10(Math.max(1, pop)) / 20, ['', name, 'Ort', '', la / 1000, lo / 1000]]); }
    r.sort((x, y) => x[0] - y[0]); L.push(...r.slice(0, 40).map(([, a]) => ({id: a[0] ? a[0].toLowerCase() : undefined, name: a[1].replace(/ (Airfield|Airport)$/, '') + (a[0] ? ` (${a[0]})` : ''), sub: [a[2], a[3]].filter(Boolean).join(', '), lat: a[4], lon: a[5]})));
  }
  $('hits').innerHTML = L.map((p, i) => `<button data-i="${i}">${esc(p.name)}${p.sub ? ` <small class="mut">${esc(p.sub)}</small>` : ''}</button>`).join('') || `<p>${air ? 'Kein Treffer. Koordinaten gehen auch.' : 'Flugplatzliste wird geladen …'}</p>`; $('hits').L = L;
}
$('q').oninput = hits; $('dlgX').onclick = () => $('dlg').close();
$('hits').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const {sub, ...p} = $('hits').L[b.dataset.i]; $('dlg').close(); pick(p); };
$('place').onclick = () => open('Startplatz wählen', p => {
  p.id = pid(p); S.place = p; S.live = true; S.day = S.ph = null; if (!S.places.some(o => pid(o) === p.id)) S.places.push(p); load();
});
$('addTp').onclick = () => open('Punkt hinzufügen', p => { S.task.push(p); save(); show(); });
$('clr').onclick = () => { S.task = []; save(); show(); };
$('tps').onclick = e => { const u = e.target.dataset.up, r = e.target.dataset.rm; if (u) S.task.splice(u - 1, 0, S.task.splice(u, 1)[0]); else if (r) S.task.splice(r, 1); else return; save(); show(); };
$('cupB').onclick = () => $('cup').click();
$('cup').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; const txt = new TextDecoder().decode(await f.arrayBuffer()), sp = l => { const o = []; l.replace(/("([^"]*(?:""[^"]*)*)"|[^,]*)(,|$)/g, (m, a, b) => { o.push((b ?? a).trim()); return ''; }); return o; };
  const ll = s => { const m = /^(\d{2,3})(\d{2}\.\d+)([NSEW])$/.exec(s || ''); return m ? (+m[1] + m[2] / 60) * (/[SW]/.test(m[3]) ? -1 : 1) : null; }; const [wp, tk = ''] = txt.split(/-{3,}\s*Related Tasks\s*-{3,}/i);
  cupPts = wp.split(/\r?\n/).map(sp).map(r => ({name: r[0], lat: ll(r[3]), lon: ll(r[4])})).filter(p => p.lat != null && p.lon != null); e.target.value = '';
  const T = tk.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^(Options|ObsZone)/i.test(l))[0]; let msg = `${cupPts.length} Punkte geladen, sie erscheinen in der Suche.`;
  if (T) { const n = sp(T).slice(1).map(x => cupPts.find(p => p.name === x)).filter(Boolean); /* erster und letzter Eintrag sind Startplatz und Landeplatz */ if (n.length >= 4) n.splice(0, 1), n.pop(); if (n.length > 1) { S.task = n; save(); msg += ' Erste Aufgabe übernommen, bitte Reihenfolge prüfen.'; } }
  $('cupMsg').textContent = msg; show();
};
/* Bedienung */
$('secDay').addEventListener('toggle', () => { if (cur && $('secDay').open) renderDay(); }); $('profW').addEventListener('toggle', () => { if ($('profW').open) profile(); }); // Diagramme messen ihre Breite erst, wenn sie sichtbar sind
$('models').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m; S.off = !m ? [] : S.off.includes(m) ? S.off.filter(k => k !== m) : [...S.off, m]; load(); };
$('resB').onclick = e => { const b = e.target.closest('[data-res]'); if (!b) return; S.set.res = +b.dataset.res; save(); show(); };
$('days').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; S.day = b.dataset.d; save(); for (const x of $('days').children) x.setAttribute('aria-pressed', x === b); show(); };
$('phases').onclick = e => { const b = e.target.closest('[data-ph]'); if (!b) return; S.ph = b.dataset.ph; show(); $('phases').querySelector('[aria-pressed=true]').focus({preventScroll: true}); };
$('dTage').onclick = $('brief').onclick = e => {
  const g = e.target.closest('[data-geh]'); if (g) { S.ph = g.dataset.geh; show(); return scrollTo({top: 0}); }
  if (e.target.closest('[data-frei]')) { const k = planKey(); if (frei[k]) delete frei[k]; else frei[k] = {am: Date.now() / 1000, gen: cur.point.generated || 0, v: tagWerte()}; try { localStorage.sfwFrei = JSON.stringify(Object.fromEntries(Object.entries(frei).slice(-60))); } catch {} briefing(); return $('brief').querySelector('[data-frei]')?.focus({preventScroll: true}); } const b = e.target.closest('[data-d]'); if (!b) return; if (ph() === 'p3') S.ph = 'p3'; S.day = b.dataset.d; save(); for (const x of $('days').children) x.setAttribute('aria-pressed', x.dataset.d === S.day); show(); };
$('bNam').onclick = () => { if (Daten.gebiet(S.place).id !== 'namibia') S.place = BW; if (!S.places.some(o => pid(o) === pid(S.place))) S.places.push(S.place); S.live = true; S.day = S.ph = null; load(); };
$('bLive').onclick = () => { if (Daten.gebiet(S.place).id === 'namibia') S.place = S.places.find(p => Daten.gebiet(p).id === 'europa') || HOME; S.live = true; S.day = S.ph = null; load(); }; [$('bDemo'), $('bDemo2')].forEach((b, i) => { b.onclick = () => { S.live = false; S.demo = i; S.day = S.ph = null; load(); }; });
$('mFree').onclick = () => { S.mode = 'free'; save(); show(); }; $('mComp').onclick = () => { S.mode = 'comp'; save(); show(); };
const luftV = () => { $('air').value = S.set.air; $('lw').value = S.set.lw; $('xp').checked = !!S.set.xpdr; $('lw').disabled = !Luft.anzahlWiesen; $('air').disabled = !Luft.da; const alt = Math.round((Date.now() / 1000 - Luft.stand) / 86400);
  $('luftI').textContent = Luft.eigen ? `Lufträume aus der Datei des Wettbewerbs (${WB.luft?.name || ''}).` : fern() ? 'Für Namibia sind weder Lufträume noch Landewiesen erfasst, die Auswahl hier wirkt dort nicht.' : [Luft.da ? `Lufträume geholt am ${new Date(Luft.stand * 1000).toLocaleDateString('de-DE')}.${alt > 35 ? ` Das ist ${alt} Tage her, bitte ./start.command --luftraum ausführen.` : ''}` : 'Luftraumdaten fehlen: ./start.command --luftraum holt sie.', Luft.anzahlWiesen ? `${f0(Luft.anzahlWiesen)} Landewiesen geladen.` : 'Landewiesen fehlen: CUPX-Dateien in den Ordner landewiesen legen und ./start.command --landewiesen ausführen.'].join(' '); };
luftReady.then(luftV); $('air').onchange = $('lw').onchange = $('xp').onchange = () => { S.set.air = +$('air').value; S.set.lw = $('lw').value; S.set.xpdr = +$('xp').checked; save(); $('spot').innerHTML = ''; show(); };
$('hour').oninput = e => { S.hour = +e.target.value; save(); $('hLab').textContent = $('hLab').textContent.replace(/um \d+/, 'um ' + S.hour); map(homeP(), fieldDay()); };
$('set').innerHTML = `<label class="f"><span>Flugzeugtyp</span><select id="type">${Object.keys(GLIDERS).map(n => `<option>${esc(n)}</option>`).join('')}</select><span class="sm mut" id="typeI"></span></label><label class="f"><span>Tempo im Hochgebirge</span><select id="mtn"><option value="1">Monatswert</option><option value="0">Thermikrechnung</option></select><span class="sm mut">Gilt von März bis September ab 1.200 m Höhenunterschied im Umkreis. Eigene Aufgaben und Wettbewerbstage rechnen immer mit der Thermik.</span></label>`
  + SET.map(([k, n, a, b, s, u]) => `<label class="f"><span>${n}: <b id="v_${k}"></b></span><input type="range" id="s_${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
const vals = () => {
  const g = GLIDERS[S.set.type], ld = Core.perf(S.set).ld; $('s_wl').min = g[4]; $('s_wl').max = g[5]; $('type').value = S.set.type; $('mtn').value = S.set.mtn;
  $('typeI').textContent = `Beste Gleitzahl laut Polare ${f0(ld)}. ${g[0] === 2 ? 'Vorgabe mit zwei Personen, ohne Wasser.' : S.set.type === STD ? '' : 'Vorgabe ohne Wasser.'} Höchstmasse laut Handbuch beachten.`;
  $('plane').textContent = S.set.type; SET.forEach(([k, , , , , u]) => { $('s_' + k).value = S.set[k]; $('v_' + k).textContent = String(S.set[k]).replace('.', ',') + u; });
}; vals(); let tm;
SET.forEach(([k]) => { $('s_' + k).oninput = e => { S.set[k] = +e.target.value; vals(); igcShow(); clearTimeout(tm); tm = setTimeout(load, 200); }; });
$('mtn').onchange = e => { S.set.mtn = +e.target.value; load(); };
$('type').onchange = e => {
  const pick = () => Object.fromEntries(OWN.map(k => [k, S.set[k]])); S.own[S.set.type] = pick(); S.set.type = e.target.value;
  const g = GLIDERS[S.set.type]; S.set.wl = g[6]; S.set.pf = 100; S.set.gl = Math.max(10, Math.min(30, Math.round(Core.perf(S.set).ld * .55))); Object.assign(S.set, S.own[S.set.type]); vals(); igcShow(); load();
};
$('plane').onclick = () => { $('dSet').open = true; $('type').scrollIntoView({block: 'center'}); $('type').focus({preventScroll: true}); };
/* ---------- Wettbewerbstag: Wettbewerb und Klasse wählen, Aufgabe mit Anmerkungen laden, am Wetter des Tages durchrechnen ---------- */
const W_ = Wettbewerb, REL = 'http://api.soaringspot.com/rel/', BSP = 'beispiel', wbM = (() => { try { return JSON.parse(localStorage.sfwWb || '{}') || {}; } catch { return {}; } })(); wbM.gesehen ||= {}; wbM.hoehe ||= {}; wbM.auf ||= {};
const wbOff = T => wbM.auf[T.id] ?? T.offen; // Abflugöffnung, von Hand gesetzt geht vor: Sie wird oft erst über Funk angesagt oder falsch eingetragen
const wbSave = () => { for (const k of ['gesehen', 'hoehe', 'auf']) { const K = Object.keys(wbM[k]); for (const x of K.slice(0, Math.max(0, K.length - 40))) delete wbM[k][x]; } try { localStorage.sfwWb = JSON.stringify(wbM); } catch {} };
const WBF = {schluessel_form: 'Der gespeicherte Schlüssel ist unvollständig. Er beginnt mit ssb_, danach folgen 40 Buchstaben und Ziffern. Lege ihn mit dem Befehl unten noch einmal ab.', schluesselbund: 'Der Schlüsselbund hat den Zugriff nicht erlaubt.', abgelehnt: 'SoaringSpot lehnt den Schlüssel ab. Entweder ist er falsch oder widerrufen, oder das Tageskontingent ist aufgebraucht.', gesperrt: 'Diese Abfrage erlaubt der persönliche Schlüssel nicht.', zuviel: 'SoaringSpot bittet um eine Pause. Versuche es in einer Minute noch einmal.', offline: 'SoaringSpot ist nicht erreichbar. Prüfe die Internetverbindung.', dienst: 'SoaringSpot hat keine verwertbare Antwort geschickt. Versuche es später noch einmal.', server: 'Der Abruf läuft nur in der App auf dem Mac. Starte sie mit ./start.command neu.'};
let wbBsp = null, wbSeq = 0; const wbHeute = () => wbM.c === BSP ? '2026-07-13' : W_.heute(wbC()?.time_zone);
const wbC = () => wbM.c === BSP ? wbBsp?.wettbewerbe[0] : WB.L.find(c => String(c.id) === wbM.c), wbKs = () => wbC()?._embedded?.[REL + 'classes'] || [], wbKl = () => wbKs().find(k => String(k.id) === wbM.k);
async function wbHol(weg, q = {}) {
  if (weg !== 'wettbewerbe' && wbM.c === BSP) return weg === 'dateien' ? {dateien: [{id: '1', name: 'beispiel-luftraum.txt', format: 'airspace/txt_openair', active: true}]} : weg === 'luftraum' ? {text: wbBsp.luftraum} : weg === 'klasse' ? {stand: null, aufgaben: wbBsp.klassen[q.id]} : {stand: null, ...wbBsp.aufgaben[q.id]};
  let o; try { const r = await fetch(`api/ss/${weg}?${new URLSearchParams(q)}`); if (!r.ok) throw 0; o = await r.json(); } catch { throw Error('server'); } if (o.fehler) throw Error(o.fehler); return o;
}
async function wbAn() {
  if (WB.alt) return; WB.alt = {place: S.place, live: S.live, demo: S.demo, day: S.day, ph: S.ph, mode: S.mode}; S.ph = 'wb'; seq++; cur = null; MD = null; stand(); show(); // läuft noch ein Laden der alten Ansicht, wird es verworfen
  wbBsp ||= await fetch('beispiel-wettbewerb.json').then(r => r.json()); if (WB.L.length) return wbKlasse(); await wbListe('');
}
function wbAus() { if (!WB.alt) return; wbSeq++; Object.assign(S, WB.alt); WB.alt = null; wbLuftAn(null); $('wbInhalt').hidden = $('wbAus').hidden = true; $('secKarte').hidden = false; load(); }
async function wbListe(q) {
  const my = ++wbSeq; WB.lade = q ? 'SoaringSpot sucht, das kann über eine Minute dauern' : 'Wettbewerbe werden geladen'; wbZeig();
  try { const o = await wbHol('wettbewerbe', q ? {q} : {}); if (my !== wbSeq) return; const alt = wbC(); WB.L = o.wettbewerbe; WB.fk = null; WB.such = q && !WB.L.length ? `Zu „${q}“ gibt es keinen Segelflugwettbewerb.` : ''; for (const c of [wbM.c !== BSP && alt, ...(wbM.zuletzt || [])]) if (c && !WB.L.some(x => x.id === c.id)) WB.L.push(c); }
  catch (e) { if (my !== wbSeq) return; WB.fk = e.message; }
  if (WB.fk && !WB.L.length) wbM.c = BSP; else if (q && WB.L.length && !WB.such) { wbM.c = String(WB.L[0].id); wbM.k = null; }
  if (wbM.c === BSP && !wbKl()) wbM.k = '90011'; else if (wbM.c && !wbC()) wbM.c = wbM.k = null; if (wbC() && !wbKl()) wbM.k = String(wbKs()[0]?.id || ''); return wbKlasse();
}
/* Luftraumdatei des Wettbewerbs: gilt nur in diesem Tab und nur für diesen Wettbewerb. Ohne sie rechnet die App mit openAIP und warnt */
async function wbLuft(my) {
  const cid = wbM.c, alt = WB.luft?.cid === cid ? WB.luft : null; if (alt?.hand) return; let g = null; try { g = JSON.parse(localStorage.sfwWbLuft || 'null'); } catch {}
  if (g?.cid === cid) { wbLuftNimm(g.text, g.name, true); return; }
  try {
    const D = (await wbHol('dateien', {id: cid === BSP ? '1' : cid})).dateien, L = D.filter(x => x.format === 'airspace/txt_openair').sort((a, b) => (b.active === true) - (a.active === true) || String(b.updated_at).localeCompare(String(a.updated_at))); if (my !== wbSeq) return;
    if (!L.length) { WB.luft = {cid, warn: D.length ? 'form' : 'keine'}; return; } const f = L[0], k = [f.id, f.updated_at].join(); if (alt?.k === k) return;
    const o = await wbHol('luftraum', {id: f.id}); if (my !== wbSeq) return; if (o.text == null) throw 0; wbLuftNimm(o.text, f.name, false, k, L.length); if (WB.luft.a) WB.luft.inaktiv = f.active === false;
  } catch { if (my === wbSeq && !alt?.a) WB.luft = {cid, warn: 'fehler'}; }
}
function wbLuftNimm(text, name, hand, k = '', viele = 1) { const o = Luft.openair(text); WB.luft = o.a.length ? {cid: wbM.c, a: o.a, name, hand, k: k || String(Date.now()), fehler: o.fehler, viele} : {cid: wbM.c, warn: 'leer', name}; return o.a.length; }
let wbLk = ''; const luftN = s => s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
function wbLuftAn(T) { // Datei einsetzen und die für die Aufgabe ausgenommenen Lufträume entfernen
  const L = WB.alt && WB.luft?.a && WB.luft.cid === wbM.c ? WB.luft : null, aus = new Set((T?.aus || []).map(luftN)), k = L ? [L.cid, L.k, ...aus].join('|') : ''; if (k === wbLk) return; wbLk = k;
  if (!L) { Luft.wechsel(null); return; } L.ohne = L.a.filter(a => aus.has(luftN(a.n))).map(a => a.n); L.offen = (T?.aus || []).filter(n => !L.a.some(a => luftN(a.n) === luftN(n))); Luft.wechsel(L.a.filter(a => !aus.has(luftN(a.n))));
}
const LFW = {laden: 'Die Luftraumdatei des Wettbewerbs wird noch geladen, das kann bis zu einer halben Minute dauern.', keine: 'Für diesen Wettbewerb ist auf SoaringSpot keine Luftraumdatei veröffentlicht.', form: 'Der Wettbewerb bietet seine Luftraumdatei nur in einem Format an, das die App nicht liest (zum Beispiel CUB).', fehler: 'Die Luftraumdatei des Wettbewerbs ließ sich nicht laden.', leer: 'In der Luftraumdatei hat die App keinen lesbaren Luftraum gefunden.'};
async function wbKlasse(still) { // still: Nachsehen im Hintergrund, ohne die Anzeige zu leeren. Geöffnete Wettbewerbe bleiben in der Liste, denn die Suche bei SoaringSpot dauert oft über eine Minute
  const my = ++wbSeq; if (!still) { WB.T = null; WB.A = []; WB.tid = null; WB.f = null; WB.hand = false; WB.lade = 'Aufgabe wird geladen'; const c = wbC(); if (c && wbM.c !== BSP) wbM.zuletzt = [c, ...(wbM.zuletzt || []).filter(x => x.id !== c.id)].slice(0, 5); } wbSave(); if (!wbC() || !wbM.k) { WB.lade = ''; cur = null; return show(); } if (!still) wbZeig();
  try {
    const o = await wbHol('klasse', {id: wbM.k}); if (my !== wbSeq) return; WB.A = [...o.aufgaben].sort((a, b) => String(b.task_date).localeCompare(a.task_date)); WB.stand = o.stand;
    const id = a => String(a._links.self.href.split('/').pop()), h = wbHeute(), heute = WB.A.find(a => a.task_date === h), c = wbC(), fertig = c.end_date < h; if (!WB.hand) WB.tid = // von selbst gewählter Tag: läuft über Mitternacht mit
      heute ? id(heute) : fertig && WB.A[0] ? id(WB.A[0]) : '';
    if (WB.tid) { const a = await wbHol('aufgabe', {id: WB.tid}); if (my !== wbSeq) return; WB.stand = a.stand; if (a.aufgabe) wbNimm(a); else WB.T = null; } else WB.T = null;
    WB.f = null;
  } catch (e) { if (my !== wbSeq) return; WB.f = e.message; }
  WB.lade = ''; if (still && cur && WB.T?.datum === S.day) return show(); wbLuftNach(my); return wbWetter();
}
// Die Luftraumdatei kann groß und langsam sein: Aufgabe und Vorgaben erscheinen vorher, bis dahin steht ein Hinweis da
async function wbLuftNach(my) { if (!WB.T) return; const vor = WB.luft?.cid === wbM.c ? WB.luft : null; if (!vor) WB.luft = {cid: wbM.c, warn: 'laden'}; await wbLuft(my); if (my === wbSeq && WB.alt && !WB.lade && WB.luft !== vor) show(); }
async function wbTag(id) { const my = ++wbSeq; WB.hand = !!id; WB.tid = id; WB.T = null; WB.f = null; if (id) { WB.lade = 'Aufgabe wird geladen'; wbZeig(); try { const a = await wbHol('aufgabe', {id}); if (my !== wbSeq) return; WB.stand = a.stand; if (a.aufgabe) wbNimm(a); } catch (e) { if (my !== wbSeq) return; WB.f = e.message; } } WB.lade = ''; wbLuftNach(my); return wbWetter(); }
function wbNimm(a) { const T = WB.T = W_.lies(a.aufgabe, a.xml), g = wbM.gesehen[T.id]; WB.neu = g ? W_.unterschied(g, W_.merk(T)) : []; if (!g) { wbM.gesehen[T.id] = W_.merk(T); wbSave(); } }
function wbWetter() { // Wetter am Wettbewerbsort laden, das Beispiel nutzt den Rückblick Dinslaken
  const T = WB.T, o = wbC()?._embedded?.[REL + 'location'], p = o && Number.isFinite(o.latitude) ? [o.latitude * 180 / Math.PI, o.longitude * 180 / Math.PI] : T?.route[0] && W_.LL(T.route[0]); S.day = T?.datum || wbHeute(); const ar = p ? DEMOS.findIndex(q => q.tag === S.day && Core.dist([q.lat, q.lon], p) < 30) : -1; S.live = wbM.c !== BSP && ar < 0; S.demo = Math.max(0, ar);
  if (!p) { cur = null; models(null); return show(); } S.place = {id: `wb${wbM.c}`, name: o?.name || wbC().name, lat: p[0], lon: p[1]}; return load();
}
const wbZeit = s => new Date(s * 1000).toLocaleString('de-DE', {weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'}) + ' Uhr';
const KLN = {club: 'Clubklasse', standard: 'Standardklasse', '15_meter': '15-m-Klasse', '18_meter': '18-m-Klasse', '20_meter': '20-m-Klasse', '13_5_meter': '13,5-m-Klasse', open: 'Offene Klasse', double_seater: 'Doppelsitzerklasse', world: 'Weltklasse', unknown: 'Klasse ohne Namen'};
function wbZeig() { // Auswahl, Schlüssel und Stand der Aufgabe
  const h = W_.heute(), grp = c => c.start_date <= h && c.end_date >= h ? 0 : c.start_date > h ? 1 : 2, opt = (v, t, an) => `<option value="${esc(v)}"${an ? ' selected' : ''}>${esc(t)}</option>`, B = wbM.c === BSP, dt = s => dObj(s).toLocaleDateString('de-DE', {day: 'numeric', month: 'numeric', year: '2-digit'});
  $('wbC').innerHTML = (wbC() ? '' : opt('', 'Bitte wählen', true)) + ['Läuft gerade', 'Demnächst', 'Weitere'].map((n, g) => { const L = WB.L.filter(c => grp(c) === g).sort((a, b) => a.start_date.localeCompare(b.start_date)); return L.length ? `<optgroup label="${n}">${L.map(c => opt(c.id, `${c.name}${c.country ? `, ${c.country}` : ''} (${dt(c.start_date)} bis ${dt(c.end_date)})`, String(c.id) === wbM.c)).join('')}</optgroup>` : ''; }).join('') + `<optgroup label="Zum Ausprobieren">${opt(BSP, 'Beispielwettbewerb (erfunden)', B)}</optgroup>`;
  $('wbKl').innerHTML = wbKs().map(k => opt(k.id, k.name || KLN[k.type] || 'Klasse ' + k.id, String(k.id) === wbM.k)).join('') || opt('', 'keine Klasse', true); const hd = wbHeute(), id = a => a._links.self.href.split('/').pop();
  $('wbT').innerHTML = (WB.A.some(a => a.task_date === hd) ? '' : opt('', WB.lade ? '…' : 'Heute (noch keine Aufgabe)', !WB.tid)) + WB.A.map(a => opt(id(a), `${dayN(a.task_date)} ${dayD(a.task_date)}${a.task_number < 0 ? ', Training' : a.task_number ? `, Tag ${a.task_number}` : ''}`, id(a) === WB.tid)).join('');
  $('wbQ').disabled = $('wbS').querySelector('button').disabled = !!WB.fk && WB.fk !== 'offline' && WB.fk !== 'zuviel'; $('wbNeu').disabled = !wbC() || !!WB.lade;
  const cmd = 'security add-generic-password -U -a "$USER" -s segelflug-soaringspot -w', fk = WB.fk;
  $('wbK').innerHTML = !fk ? '' : `<div class="hin"><h2>${fk === 'schluessel_fehlt' ? 'Noch ein Schritt bis zu echten Wettbewerben' : 'SoaringSpot antwortet nicht wie erwartet'}</h2>${['schluessel_fehlt', 'schluessel_form', 'abgelehnt'].includes(fk) ? `${fk === 'schluessel_fehlt' ? '<p>Der Abruf braucht deinen eigenen, kostenlosen Schlüssel von SoaringSpot. Bis dahin siehst du hier eine erfundene Beispielaufgabe.</p>' : `<p>${WBF[fk]}</p>`}<details><summary>Schlüssel einrichten, dauert zwei Minuten</summary><ol><li>Melde dich auf <a href="https://www.soaringspot.com/profile" target="_blank" rel="noopener">soaringspot.com/profile</a> an und lege unter „API keys“ einen Schlüssel an.</li><li>Kopiere den Schlüssel, füge dann diesen Befehl im Programm Terminal ein und drücke Enter:<code>${esc(cmd)}</code><button data-kop="${esc(cmd)}">Befehl kopieren</button></li><li>Terminal fragt zweimal nach dem Kennwort. Füge beide Male den Schlüssel ein. Er bleibt dabei unsichtbar und landet nur im Schlüsselbund deines Macs.</li></ol><p>Schicke den Schlüssel nie in einen Chat und lege ihn nicht im Projektordner ab.</p></details>` : `<p>${WBF[fk] || WBF.dienst}</p>`}<p><button class="pri" data-wbneu>${fk === 'schluessel_fehlt' ? 'Schlüssel ist gespeichert, jetzt abrufen' : 'Noch einmal versuchen'}</button></p></div>`;
  const T = WB.T; $('wbSt').innerHTML = WB.lade ? `${WB.lade} …` : [WB.such && esc(WB.such), WB.f && `<b>${WBF[WB.f] || WBF.dienst}</b>${T ? ' Gezeigt wird der zuletzt geladene Stand.' : ''}`, B ? '<b>Erfundene Aufgabe</b>, gerechnet mit dem echten Wetter aus dem Rückblick vom 13. Juli 2026.' : WB.stand ? `<b>${T ? 'Aufgabe' : 'Klasse'} abgerufen ${wbZeit(WB.stand)}</b>${S.day === wbHeute() ? ', wird bei offener Seite alle fünf Minuten geprüft' : ''}.` : '', T && (T.version || T.geaendert) && `Version ${T.version ?? '?'}${T.geaendert ? `, laut SoaringSpot geändert ${dayD(T.geaendert.slice(0, 10))} um ${T.geaendert.slice(11, 16)}` : ''}.`].filter(Boolean).join(' ');
}
const wbHerk = w => w.q === 'daten' ? `<span class="q">aus den Aufgabendaten${w.auch ? ', die Anmerkungen sagen dasselbe' : ''}</span>` : `<span class="q txt">aus Text erkannt, bitte prüfen</span><span class="q">„${esc(w.z)}“</span>`;
function wbRechne(T, fe, set) { // alles Teure einmal je Aufgabe, Wetter und Einstellung
  const d = fieldDay(), Fs = cur.fields, key = JSON.stringify([T.id, W_.merk(T), wbOff(T), set, wbLk, S.day, Fs.map(F => [F.model, F.init]), cur.point.generated, fe]); if (cur.wb?.key === key) return cur.wb.o;
  const pts = T.route.map(W_.LL), grenzen = fe ? [[fe.bis, 0], [fe.ende, 1], [99, 2]] : [[99, 2]]; let o = null;
  if (T.aat) { let A = null, st = 0; for (const [b, s] of grenzen) { A = W_.aat(Fs, d, T.route, set, wbOff(T), b, T.dauer); st = s; if (A.geht) break; } o = A.geht ? {A, st, pts: A.pts, km: A.km, x: A.x, von: A.von, bis: A.bis} : {A, pts: T.route.map(W_.LL), km: W_.laenge(pts), sw: A.sw}; }
  else { const sw = W_.sweep(Fs, d, pts, set, wbOff(T)); let a = null, st = 0; for (const [b, s] of grenzen) { a = W_.abflug(sw, b); st = s; if (a) break; } o = {sw, st, pts, km: W_.laenge(pts), ...(a ? {x: a.x, von: a.von, bis: a.bis, letzter: a.letzter, danach: a.danach} : {})}; }
  if (o.x) { if (REIHUNG) o.reih = W_.reihungen(Fs, d, o.x.r, o.pts); o.schwer = W_.schwer(o.x.r, o.pts, set); if (!T.aat) o.um = W_.umwege(Fs, d, o.pts, o.x.t0, set); }
  cur.wb = {key, o}; if (o.x || o.sw?.length) fbWett(T, o); return o;
}
function wettb() {
  if (!WB.alt) return; wbLuftAn(WB.T); wbZeig(); const T = WB.T, lu = WB.luft?.cid === wbM.c ? WB.luft : null, c = wbC(), kl = wbKl(), I = $('wbInhalt'), E = $('wbAus'), v = (a, b) => { $('verdict').innerHTML = b ? `${esc(a)}<span class="vh">, </span><span class="zus">${esc(b)}</span>` : esc(a); };
  routes = []; I.hidden = E.hidden = true; $('secKarte').hidden = true; $('mehr').hidden = true; $('band').setAttribute('hidden', ''); $('lead').textContent = c ? `${c.name}${kl ? `, ${kl.name}` : ''}${T?.datum ? `, ${datum(T.datum)}` : '.'}` : ''; const ende = () => { $('map').innerHTML = ''; };
  if (T) $('lead').innerHTML = `${esc($('lead').textContent)} ${wbM.c === BSP ? 'Erfundene Aufgabe.' : `<b>Aufgabe abgerufen ${wbZeit(WB.stand)}.</b>`}${WB.f ? ` <b>${WBF[WB.f] || WBF.dienst}</b>` : ''}${WB.neu.length ? ` <button data-aend>Aufgabe geändert: ${WB.neu.length} ${WB.neu.length === 1 ? 'Punkt' : 'Punkte'} ansehen</button>` : ''}`;
  if (WB.lade) { v(WB.lade); return ende(); } if (!c) { v('Wettbewerb und Klasse wählen'); return ende(); } if (!T && WB.f) { v('Die Aufgabe ließ sich nicht laden'); return ende(); }
  if (!T) { const h = wbHeute(); v(c.start_date > h ? 'Der Wettbewerb hat noch nicht begonnen' : c.end_date < h ? 'Für diese Klasse gibt es keine Aufgaben' : 'Für heute ist noch keine Aufgabe veröffentlicht', c.start_date > h ? `Er beginnt am ${datum(c.start_date)}` : c.end_date < h ? '' : wbM.c === BSP ? 'So sieht es aus, bevor die Aufgabe da ist.' : 'Die App prüft alle fünf Minuten, solange diese Seite offen ist.'); return ende(); }
  // Aufgabe und Vorgaben gibt es immer, auch ohne Wetter
  const km = T.dist ? T.dist / 1000 : W_.laenge(T.route.map(W_.LL)), art = T.aat ? `Sektorenaufgabe (AAT), Mindestzeit ${hm(T.dauer / 3600)} Std.` : `Renntag, ${f0(km)} km`, N = T.route, logs = T.log.filter(l => l.t);
  I.hidden = false; I.innerHTML = `${T.status === 'cancelled' ? '<p class="warn"><b>Diese Aufgabe ist abgesagt.</b></p>' : ''}${WB.neu.length ? `<div class="hin" role="alert"><h2>Die Aufgabe hat sich geändert</h2><p>Seit du sie zuletzt bestätigt hast:</p><ul>${WB.neu.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${logs[0] ? `<p>Hinweis der Wettbewerbsleitung zu Version ${logs[0].v}: „${esc(logs[0].t)}“</p>` : ''}<p><button class="pri" data-gelesen>Gelesen, neuen Stand übernehmen</button></p></div>` : ''}
    ${N.length && !lu?.a ? `<div class="hin" role="alert"><h2>Luftraum des Wettbewerbs ${lu?.warn === 'laden' ? 'wird geladen' : 'fehlt'}</h2><p>${LFW[lu?.warn] || LFW.fehler} Gerechnet wird mit openAIP. Das kann von den Vorgaben des Wettbewerbs abweichen und zu Strafpunkten führen.</p><p><button data-luft>Luftraumdatei von Hand laden (OpenAir)</button></p></div>` : ''}${lu?.fehler?.length ? `<div class="hin" role="alert"><h2>Luftraumdatei nicht vollständig gelesen</h2><p>${lu.fehler.length === 1 ? 'Ein Eintrag fehlt' : `${lu.fehler.length} Einträge fehlen`} in der Rechnung, bitte selbst prüfen: ${esc(lu.fehler.slice(0, 12).join(', '))}${lu.fehler.length > 12 ? ' und weitere' : ''}.</p></div>` : ''}<div class="cols"><div><h2>Vorgaben</h2><div class="bar" style="margin:0 0 10px"><label class="f">Abflugöffnung für die Rechnung<input type="time" id="wbAuf" value="${wbOff(T) == null ? '' : hm(wbOff(T)).padStart(5, '0')}"></label>${wbM.auf[T.id] != null ? '<button data-aufauto>Wie in der Aufgabe</button>' : ''}</div>${wbM.auf[T.id] != null ? `<p class="sm warn">Von dir eingetragen. In der Aufgabe steht ${T.offen == null ? 'keine Zeit' : `${hm(T.offen)} Uhr`}.</p>` : ''}<ul class="vorg">${W_.vorgaben(T).map(z => `<li><b>${z.n}</b><div>${z.w.map(w => `<div>${esc(w.t)}${wbHerk(w)}</div>`).join('') || '<span class="mut">nicht gefunden, bitte Briefing beachten</span>'}${z.streit ? '<p class="warn sm" style="margin-top:6px">Daten und Text nennen verschiedene Werte. Kläre das vor dem Start.</p>' : ''}</div></li>`).join('')}</ul></div>
    <div><h2>Anmerkungen im Original</h2><pre class="orig">${esc([T.notes, T.info, T.fuss].filter(Boolean).join('\n\n').trim() || 'Keine Anmerkungen veröffentlicht.')}</pre>${logs.length && !WB.neu.length ? `<details><summary>Änderungen durch die Wettbewerbsleitung</summary><ul>${logs.map(l => `<li>Version ${l.v}: ${esc(l.t)}</li>`).join('')}</ul></details>` : ''}<p class="sm mut" style="margin-top:12px">Es gelten allein das Aufgabenblatt, das Briefing und der Funk des Wettbewerbs.</p>${N.length ? wbLuftT(T) : ''}</div></div>
    <details${N.length < 7 ? ' open' : ''}><summary>Wendepunkte und Sektoren</summary><div style="overflow-x:auto"><table><thead><tr><th>Punkt</th><th style="text-align:left">Sektor</th><th>Schenkel km</th><th>Kurs</th></tr></thead><tbody>${N.map((p, i) => `<tr><td>${i ? i === N.length - 1 ? 'Ziel: ' : `${i}. ` : 'Abflug: '}${esc(p.name)}</td><td style="text-align:left">${W_.form(p)}${p.maxh ? `, bis ${f0(p.maxh)} m` : ''}</td><td>${i ? f1(Core.dist(W_.LL(N[i - 1]), W_.LL(p))) : ''}</td><td>${i ? f0(W_.kurs(W_.LL(N[i - 1]), W_.LL(p))) + '°' : ''}</td></tr>`).join('')}</tbody></table></div><p class="sm mut" style="margin-top:8px">Von Mitte zu Mitte zusammen ${f1(W_.laenge(N.map(W_.LL)))} km${T.dist ? `, laut Aufgabe ${f1(T.dist / 1000)} km` : ''}${T.dmin && T.dmax ? `, mit den Sektoren ${f1(T.dmin / 1000)} bis ${f1(T.dmax / 1000)} km` : ''}.${T.starts > 1 ? ` Es gibt ${T.starts} Abflugpunkte, gerechnet wird mit dem ersten.` : ''}${T.zufall ? ' Die Reihenfolge der Wendepunkte ist frei, gerechnet wird die eingetragene.' : ''}</p></details>`;
  const x = cur && S.day === T.datum ? dayX() : null, d = x ? fieldDay() : -1; $('mehr').hidden = !x; if (x) renderDay();
  const fehlt = N.length < 2 ? 'Die Aufgabe hat noch keine Wendepunkte.' : !cur ? `${$('verdict').textContent}. ${S.live && !MD ? 'Gerechnet wird nur für Mitteleuropa und Namibia.' : ''}` : d < 0 ? `Für ${datum(T.datum)} liegen keine Wetterdaten für Strecken vor. ${T.datum >= wbHeute() ? 'Neue Daten rechnet ./start.command --neu, die Strecken reichen fünf Tage voraus.' : 'Vergangene Tage rechnet die App nicht nach.'}` : S.live && Date.now() / 1000 - cur.point.generated >= 129600 ? 'Die letzte Rechnung ist älter als 36 Stunden. Eine Abflugzeit daraus wäre nicht verlässlich. Neue Daten rechnet ./start.command --neu.' : '', alt = /älter als 36/.test(fehlt);
  if (fehlt) { T.status === 'cancelled' ? v('Aufgabe abgesagt', art) : v(art, alt ? 'Die Prognose ist zu alt für eine Abflugzeit' : 'Aufgabe geladen, die Wetterrechnung fehlt'); $('lead').insertAdjacentText('beforeend', ' ' + fehlt); return ende(); }
  const fe = fen(x.c), Z = N.at(-1), sh = W_.starthoehe(T, Z.elev ?? boden(Z.lat, Z.lon)), ohne = {...S.set, mtn: 0}, o = wbRechne(T, fe, sh ? {...ohne, startH: sh.v} : ohne), A = o.A, sp_ = (a, b) => a === b ? `${hm(a)} Uhr` : `${hm(a)} bis ${hm(b)} Uhr`, mod = cur.fields.map(F => NAMES[F.model]), sl = o.x ? o.x.r.reduce((k, r, i, L) => r.t > L[k].t ? i : k, 0) : 0;
  $('secKarte').hidden = false; $('comp').hidden = true; $('hour').value = S.hour; $('hLab').textContent = `Steigen um ${S.hour} Uhr (nach ${mod[0]})`; $('rTitle').textContent = 'Aufgabe auf der Karte'; $('rSub').textContent = `Abflug alle 15 Minuten durchgerechnet, mit ${srcs()} und ${S.set.type}.${wbOff(T) == null ? ' Eine Abflugöffnung ist nicht eingetragen, deshalb beginnt die Rechnung um 9 Uhr.' : ''}${forced()}`;
  const zonen = N.flatMap((_, i) => W_.umriss(N, i)), namen = N.map(p => p.name); let h = '';
  if (T.status === 'cancelled') v('Aufgabe abgesagt', art);
  if (!o.x) {
    const weit = z => Math.min(...z.r.map(r => r.km)), z = [...o.sw].sort((p, q) => q.r.filter(r => r.ok).length - p.r.filter(r => r.ok).length || weit(q) - weit(p))[0], m = z.r.reduce((k, r, i, L) => r.ok ? k : k < 0 || r.km < L[k].km ? i : k, -1), f = z.r[m], gut = mod.filter((_, i) => z.r[i].ok), leer = f.why === 'außerhalb der Daten'; routes = [{pts: o.pts, namen, zonen, pfeil: null, r: f}]; const grund = f.why === 'Luftraum' ? `Luftraum: ${sperre(f)}` : whyAt(f);
    if (T.status !== 'cancelled') if (leer) v(art, 'Die Aufgabe reicht über die Wetterdaten hinaus'); else v(gut.length ? 'Die Modelle sind sich über die Aufgabe nicht einig' : 'Die Aufgabe geht nach der Rechnung nicht auf', gut.length ? `Nur ${gut.join(' und ')} kommt ins Ziel, ${mod[m]} endet bei Kilometer ${f0(f.km)} von ${f0(o.km)}` : f.km < 1 ? 'Zu keiner Zeit trägt die Thermik am Abflug' : `Im besten Fall bis Kilometer ${f0(f.km)} von ${f0(o.km)}`); h = leer ? `<p><b>Für einen Teil der Aufgabe fehlen Wetterdaten.</b> Gerechnet wird rund 300 km um ${esc(S.place.name)}, ${mod[m]} hat ab Kilometer ${f0(f.km)} keine Werte. Das ist kein Urteil über das Wetter.</p>` : `<p><b>${A ? 'Auch auf dem kürzesten Weg durch die Sektoren führt keine Abflugzeit' : 'Keine Abflugzeit führt'} in allen Modellen ins Ziel.</b> Bei Abflug um ${hm(z.t0)} Uhr${gut.length ? ` kommt ${gut.join(' und ')} an, in ${mod[m]} endet der Flug` : ` endet der Flug in ${mod[m]}`}: ${grund}</p>`;
  } else {
    const r = o.x.r[sl], dur = r.t - o.x.t0, spf = o.st === 1 ? ' Das geht nur ohne deine Reserve vor dem Thermikende.' : o.st === 2 ? ' Die Ankunft liegt nach dem Thermikende der Modellmehrheit.' : '';
    bild = {g: 'gut', f: fe, ab: {von: o.von, bis: o.bis}}; tagband(); const schnitt = A ? o.km / Math.max(A.t, dur) : o.km / dur;
    if (T.status !== 'cancelled') v(`Abflug ${sp_(o.von, o.bis)}`, ['', 'Nur ohne deine Reserve: ', 'Ankunft erst nach dem Thermikende: '][o.st] + (A ? `Zieldistanz ${f0(o.km)} km für ${hm(T.dauer / 3600)} Std. Mindestzeit, Ankunft gegen ${hm(r.t)} Uhr` : `${f0(o.km)} km in etwa ${hm(dur)} Std., Ankunft gegen ${hm(r.t)} Uhr`));
    routes = [{pts: o.pts, namen, zonen, pfeil: null, t0: o.x.t0, r, schwer: o.schwer}]; const Et = cur.fields.map((F, i) => Briefing.etappen(F, d, {pts: o.pts, t0: o.x.t0, r: o.x.r[i]})), beide = f => Et.map(f).join(' / '), H0 = o.x.r.map(q => q.log[0][3]), hoch0 = Math.max(...H0), r50 = v => f0(Math.round(v / 50) * 50);
    h = `<h2>Wann abfliegen</h2><p class="gross">${sp_(o.von, o.bis)}</p><p>Am schnellsten ist der Abflug um ${hm(o.x.t0)} Uhr mit ${f0(schnitt)} km/h im vorsichtigeren Modell.${o.von !== o.bis ? ' Im ganzen Zeitraum bleibt der Schnitt innerhalb von 3 %.' : ''}${o.letzter > o.bis ? ` Der letzte Abflug, der ${o.st ? '' : 'mit Reserve '}in allen Modellen ankommt, ist um ${hm(o.letzter)} Uhr.` : ''}${o.danach ? ` Ab ${hm(o.danach.t0)} Uhr reicht es in ${mod[o.danach.m]} nicht mehr: ${o.danach.r.ok ? 'Die Ankunft liegt nach der Grenze.' : o.danach.r.why === 'Luftraum' ? 'Luftraum, ' + sperre(o.danach.r) : whyAt(o.danach.r)}` : ''}${spf}</p>
      <p>Arbeitshöhe beim Abflug rund ${r50(Math.min(...H0)) === r50(hoch0) ? r50(hoch0) : `${r50(Math.min(...H0))} bis ${r50(hoch0)}`} m${sh ? hoch0 > sh.v + 1 ? `, erlaubt sind ${sh.q === 'daten' ? '' : 'laut Text '}höchstens ${f0(sh.v)} m über NN. Der Flug beginnt deshalb in ${f0(sh.v)} m. Das Steigen auf Arbeitshöhe kostet ${(m => m < 1 ? 'weniger als eine Minute' : m === 1 ? 'etwa eine Minute' : `etwa ${m} Minuten`)(Math.round(Math.max(...o.x.r.map(q => Math.max(0, q.log[0][3] - sh.v) / Core.perf(S.set).net(q.log[0][2]) / 60))))} und ist eingerechnet` : `, unter der ${sh.q === 'daten' ? '' : 'im Text genannten '}Grenze von ${f0(sh.v)} m über NN` : ''}.${sh && !sh.ref ? ' Der Bezug der erlaubten Höhe steht nicht im Text, angenommen ist über NN.' : sh?.ref === 'agl?' ? ' Der Bezug der erlaubten Höhe steht nicht im Text. Über NN läge sie kaum über dem Platz, angenommen ist deshalb über Grund. Bitte prüfen.' : ''}</p>`;
    if (A) {
      const art_ = {lang: 'schon der kürzeste Weg dauert länger als die Mindestzeit', kurz: 'auch der weiteste Weg ist vor Ablauf der Mindestzeit geschafft', ende: 'das Thermikende begrenzt die Strecke, die Mindestzeit wird nicht erreicht'};
      h += `<h2>Wie weit in die Sektoren</h2><p class="gross">${f0(o.km)} km</p><p>Möglich sind ${f0(A.min)} bis ${f0(A.max)} km. Für ${hm(A.soll)} Std., also fünf Minuten über der Mindestzeit, ergeben sich: ${A.je.map((q, i) => `${mod[i]} ${f0(q.km)} km${art_[q.art] ? ` (${art_[q.art]})` : ''}`).join(', ')}. Vorgeschlagen ist der kürzere Weg.</p><p>Flugzeit auf diesen ${f0(o.km)} km: ${o.x.r.map((q, i) => { const m = Math.round((q.dur - A.t) * 60); return `${mod[i]} ${hm(q.dur)} Std. (${m < 0 ? `${-m} Minuten zu früh` : `${m} Minuten über der Mindestzeit`})`; }).join(', ')}.${o.x.r.some(q => q.dur < A.t) ? ' Wer zu früh ankommt, verschenkt Schnitt: Die Wertung rechnet mindestens mit der Mindestzeit.' : ''}</p><ul>${A.tiefe.filter(Boolean).map(q => `<li><b>${esc(N[q.i].name)}</b>: ${q.km < 1 ? 'etwa die Sektormitte' : `${f0(q.km)} km nach ${Briefing.richtung(q.kurs)} von der Sektormitte`}</li>`).join('')}</ul><p>${wbVar(A, N, cur.fields)}${A.variante?.ende.length ? '' : ' Läuft es besser als gerechnet, fliege im letzten Sektor weiter hinein, sonst drehe dort früher um.'}</p>`;
    }
    h += `<h2>Schenkel</h2><div style="overflow-x:auto"><table><thead><tr><th>Nach</th><th>km</th><th>Zeit</th><th>Steigen</th><th>Höhe m</th><th>Wind</th><th>km/h</th></tr></thead><tbody>${Et[0].map((q, i) => `<tr><td>${esc(namen[i + 1])}</td><td>${f0(q.km)}</td><td>${hm(q.von)}–${hm(q.bis)}</td><td>${beide(e => e[i] ? f1(e[i].steigen) : '–')}</td><td>${beide(e => e[i] ? f0(Math.round(e[i].hoehe / 50) * 50) : '–')}</td><td>${beide(e => e[i] ? `${Math.round(e[i].laengs) > 0 ? '+' : ''}${Math.round(e[i].laengs)}` : '–')}</td><td>${beide(e => e[i] ? f0(e[i].v) : '–')}</td></tr>`).join('')}</tbody></table></div><p class="sm mut" style="margin-top:8px">Reihenfolge ${mod.join(' / ')}, Zeiten nach ${mod[0]}. Steigen in m/s, gerechnete Flughöhe über NN. Wind längs in km/h, plus ist Rückenwind.</p>`;
    h += wbStellen(o, namen, mod) + wbUmweg(o, namen) + (REIHUNG ? wbReih(o, namen, mod) : '') + wbBoden(o, namen);
    wbEnde(T, o, sl, d, x);
  }
  $('routes').innerHTML = h; fokus = null; fokusZu = JSON.stringify(routes.map(q => q.pts)); map(homeP(), d); profile();
}
const himmel = g => ['nördlich', 'nordöstlich', 'östlich', 'südöstlich', 'südlich', 'südwestlich', 'westlich', 'nordwestlich'][Math.round(g / 45) % 8], minT = m => m < 1.5 ? 'etwa eine Minute' : `etwa ${f0(m)} Minuten`;
function wbStellen(o, N, mod) { // Abschnitte, die mehr Zeit kosten als der Rest der Aufgabe
  const grund = q => { const g = []; if (q.gleit) g.push(`${f0(q.gleit)} km ohne nutzbare Thermik`); if (q.w < -8) g.push(`${f0(-q.w)} km/h Gegenwind`); if (q.st < .85 * q.ms) g.push(`Steigen nur ${f1(q.st)} statt ${f1(q.ms)} m/s`); if (q.mh - q.h > 200) g.push(`Flughöhe bis auf ${f0(Math.round(q.h / 50) * 50)} m`); if (q.deckel) g.push('Luftraum begrenzt die Höhe'); return g.join(', ') || 'mehrere kleine Nachteile zusammen'; };
  return `<h2 style="margin-top:22px">Schwierige Stellen</h2>${o.schwer.length ? `<ul class="vorg">${o.schwer.map(q => { const m = q.je.reduce((a, b) => b.min > a.min ? b : a), tm = Math.min(...q.je.map(j => j.t)); return `<li><b>Kilometer ${f0(q.a)} bis ${f0(q.b)}</b><div><div>Schenkel nach ${esc(N[q.leg])}, ab etwa ${hm(tm)} Uhr, ${esc(near(q.p[q.p.length >> 1], true))}.</div><div>${grund(m)[0].toUpperCase() + grund(m).slice(1)}. ${q.min >= 1 ? `Kostet ${minT(q.min)} gegenüber dem Mittel der Aufgabe. ` : ''}${q.modelle === mod.length && mod.length > 1 ? 'Beide Modelle sehen das.' : `Das sieht nur ${NAMES[cur.fields[q.je[0].m].model]}.`}</div></div></li>`; }).join('')}</ul>` : '<p>Die Rechnung findet keinen Abschnitt, der deutlich mehr Zeit kostet als der Rest der Aufgabe.</p>'}<p class="sm mut">Auf der Karte gelb. Die Modelle haben Maschen von rund 30 km, örtliche Lücken in der Thermik sehen sie nicht. Ohne Eintrag heißt deshalb nicht ohne Risiko.</p>`;
}
function wbUmweg(o, N) { // Versatz bis 30 km je Schenkel, nur nach Wind und Thermik der Modelle
  const U = o.um, kopf = '<h2 style="margin-top:22px">Umwege</h2>'; if (!U || !U.L.length) return o.A ? '' : kopf + '<p>Für diese Schenkel ist kein Umweg gerechnet.</p>';
  const G = U.L.filter(q => q.lohnt), Z = U.L.filter(q => q.zehn != null), leicht = Z.filter(q => q.zehn > -1);
  return `${kopf}${G.length ? `<ul class="vorg">${G.map(q => `<li><b>Schenkel nach ${esc(N[q.i])}</b><div>Bis ${f0(Math.abs(q.best.o))} km ${himmel(q.best.seite)} der Kurslinie, ${esc(near(q.best.m, true))}: ${f0(q.best.mehr)} km mehr, spart in jedem Modell mindestens ${minT(q.best.plus)}.</div></li>`).join('')}</ul>${U.ges && G.length > 1 ? `<p>Zusammen ${minT(U.ges.plus)}.</p>` : ''}` : '<p><b>Nach Wind und Thermik der Modelle lohnt sich kein Umweg.</b> Geprüft ist je Schenkel ein Versatz bis 30 km nach beiden Seiten.</p>'}${Z.length ? `<p>Spielraum für bessere Wolken, Kosten von 10 km Versatz zur günstigeren Seite: ${Z.map(q => `nach ${esc(N[q.i])} ${q.zehn >= -.5 ? 'fast nichts' : minT(-q.zehn)}`).join('; ')}.</p>` : ''}`;
}
function wbReih(o, N, mod) { // nur Hinweis, kein Tempozuschlag
  const lage = w => w <= 30 ? 'fast längs zum Schenkel, das kann helfen' : w >= 60 ? 'quer zum Schenkel' : 'schräg zum Schenkel', G = {}; for (const q of o.reih) (G[q.leg] ||= []).push(q);
  return `<h2 style="margin-top:22px">Reihungen</h2>${o.reih.length ? `<ul class="vorg">${Object.entries(G).map(([l, L]) => { const q = L.reduce((a, b) => b.b - b.a > a.b - a.a ? b : a), M = new Set(L.map(z => z.m)); return `<li><b>Schenkel nach ${esc(N[l])}</b><div>Möglich bei Kilometer ${f0(q.a)} bis ${f0(q.b)}, Richtung etwa ${f0(Math.round((q.zug % 180) / 10) * 10)}° zu ${f0(Math.round((q.zug % 180) / 10) * 10 + 180)}°, Wind ${f0(q.s)} km/h, ${lage(q.winkel)}. ${M.size === mod.length ? 'Das ergeben alle gerechneten Modelle.' : `Das ergibt nur ${NAMES[cur.fields[q.m].model]}.`}</div></li>`; }).join('')}</ul>` : '<p><b>Kein Hinweis aus Windstärke und Thermikhöhe.</b> Das schließt Reihungen nicht aus: Bei mäßigem Wind entstehen sie, wenn er mit der Höhe dreht, und das erkennt die App noch nicht.</p>'}<p class="sm mut">Näherung aus Mittelwind und Thermikhöhe, nicht im Schnitt eingerechnet.${o.reih.length ? ' Reihungen durch Winddrehung mit der Höhe erkennt die App noch nicht.' : ''}</p>`;
}
function wbBoden(o, N) { // Bewuchs und Bodenfeuchte, nur Hinweis
  const f = bodenF(); if (!Boden.da && !f) return ''; const F0 = cur.fields[0], lg = o.x.r[0].log, vz = km => { const q = lg.find(e => e[0] >= km) || lg.at(-1), w = Core.at(F0, fieldDay(), q[1], q[6], q[7]); if (!w) return [0, 0]; const s = .4 * Math.max(0, q[9] - w[4]) / 3.6 / 1000; return [-w[3] * s / 111.2, -w[2] * s / 111.2 / Math.cos(q[6] * Math.PI / 180)]; }, L = Boden.schenkel(o.pts, f, vz), p = v => v == null ? '–' : `${f0(v)} %`, seen = L.flatMap((q, i) => q.seen.map(z => `Kilometer ${f0(z.a)} bis ${f0(z.b)} (${esc(near(z.p[z.p.length >> 1], true))})`)), B = L.map((q, i) => ({...q, i})).filter(q => q.nfk != null), nass = B.filter(q => q.nfk >= 80 && q.teil >= .5), un = f && L.some(q => q.teil < .9);
  return `<h2 style="margin-top:22px">Boden und Bewuchs</h2><p><b>Nur ein Hinweis, nicht eingerechnet.</b> Über Wald steigt es im Mittel etwas besser: An 38 Flachlandflügen waren es rund 0,3 m/s zwischen ganz bewaldetem und waldfreiem Boden. ${seen.length ? `Gewässer oder Feuchtgebiete, dort ist eher schwache Thermik zu erwarten: ${seen.join('; ')}.` : 'Unter der Kurslinie liegen keine größeren Gewässer oder Feuchtgebiete.'}${nass.length ? ` Feuchter Boden, dort setzt die Thermik eher später ein: ${nass.map(q => `Schenkel nach ${esc(N[q.i + 1])}`).join('; ')}.` : ''}</p><div style="overflow-x:auto"><table><thead><tr><th>Nach</th><th>Wald</th><th>Gewässer, Feuchtgebiet</th><th>Bodenfeuchte</th></tr></thead><tbody>${L.map((q, i) => `<tr><td>${esc(N[i + 1])}</td><td>${p(q.wald)}</td><td>${p(q.nass)}</td><td>${q.nfk == null ? 'keine Daten' : `${f0(q.nfk)} %, ${Boden.stufe(q.nfk)}${q.teil < .9 ? '*' : ''}`}</td></tr>`).join('')}</tbody></table></div><p class="sm mut" style="margin-top:8px">${f ? `Bodenfeuchte vom ${datum(f.tag)} in Prozent des für Pflanzen nutzbaren Wassers, 0 bis 60 cm tief (Deutscher Wetterdienst).${un ? ' Sie gibt es nur für Deutschland, * heißt: nur für einen Teil des Schenkels.' : ''}` : 'Eine Bodenfeuchte für diesen Tag ist nicht geladen.'} ${esc(Boden.quelle)}. Kleine Flussauen sind nicht erfasst. Ausgewertet ist der Boden nach Wind versetzt auf der Luvseite, weil der Aufwind mit dem Wind wandert.</p>`;
}
const wbLuftT = T => `<h2>Luftraumdatei</h2>${(l => l ? `<p><b>Grundlage ist die Luftraumdatei des Wettbewerbs:</b> ${esc(l.name)}, ${l.a.length === 1 ? 'ein Luftraum' : `${l.a.length} Lufträume`}${l.hand ? ', von Hand geladen' : ''}.${l.viele > 1 ? ` SoaringSpot führt ${l.viele} Dateien, genommen ist die neueste aktive.` : ''}${l.inaktiv ? ' <b>SoaringSpot führt sie als nicht aktiv,</b> bitte mit der gültigen Datei vergleichen.' : ''}${l.ohne?.length ? ` Für diese Aufgabe ausgenommen und nicht eingerechnet: ${esc(l.ohne.join(', '))}.` : ''}${l.offen?.length ? ` <b>Nicht in der Datei gefunden:</b> ${esc(l.offen.join(', '))}.` : ''}</p>` : `<p><b>Grundlage ist openAIP, nicht die Luftraumdatei des Wettbewerbs.</b>${T.aus.length ? ' Die ausgenommenen Lufträume sind nicht aus der Rechnung entfernt.' : ''}</p>`)(WB.luft?.cid === wbM.c && WB.luft.a ? WB.luft : null)}<p class="sm mut">NOTAM fehlen. Prüfe den Luftraum immer in den Unterlagen des Wettbewerbs.</p><p><button data-luft>${WB.luft?.a ? 'Andere Luftraumdatei laden' : 'Luftraumdatei laden (OpenAir)'}</button>${WB.luft?.hand ? ' <button data-luftweg>Geladene Datei entfernen</button>' : ''}</p>`; // Grundlage der Lufträume, auch sichtbar, wenn die Aufgabe nicht aufgeht
function wbVar(A, N, F) { // was der Vergleich der Varianten ergeben hat
  const q = A.vorteil, name = q && `${esc(N[q.i].name)} ${q.art === 'seitlich' ? 'seitlich versetzt' : `${q.art} als die anderen Sektoren`}`, plus = q && f1(Math.max(0, q.kmh)); if (!A.varianten || !q) return 'Alle Sektoren sind dabei gleichmäßig genutzt.';
  if (A.variante?.ende.length) return `<b>Sicherer mit ${name}.</b> Bei gleichmäßiger Nutzung kommt ${A.variante.ende.map(q => `${NAMES[F[q.m].model]} nur bis ${f0(q.km)} km`).join(' und ')} rechtzeitig ans Ziel, weitere Wege enden vorher oder nach dem Thermikende. Das umgeht der Versatz. Verglichen wurden ${A.varianten} Varianten.`;
  return A.variante ? `<b>Schneller mit ${name}.</b> Das bringt im vorsichtigeren Modell ${plus} km/h gegenüber gleichmäßiger Nutzung und ist in allen Modellen im Vorteil. Verglichen wurden ${A.varianten} Varianten.` : `Alle Sektoren sind dabei gleichmäßig genutzt. ${A.varianten} Varianten wurden verglichen, ${q.alle && q.kmh > .05 ? `die beste (${name}) bringt nur ${plus} km/h` : 'keine ist in allen Modellen schneller'}.`;
}
function wbEnde(T, o, sl, d, x) { // Endanflug, Wetterlage, Luftraum und Landefelder
  const Z = T.route.at(-1), r = o.x.r[sl], F = cur.fields[sl], platz = Z.elev ?? boden(Z.lat, Z.lon), auto = W_.zielhoehe(T), eig = wbM.hoehe[T.id], q = eig || auto || {v: 200, ref: 'agl', q: 'annahme'}, ref = q.ref || 'agl', zh = q.v + (ref === 'agl' ? platz : 0), ring = Z.linie ? 0 : Z.r1 / 1000;
  const letzte = r.log.filter(e => e[0] > r.km - 60), P = Core.perf(S.set), mc = Math.max(0, Math.round(P.net(letzte.reduce((s, e) => s + e[2], 0) / letzte.length) * 10) / 10), a = W_.endanflug(F, d, o.pts, r, S.set, zh, ring, mc), b = W_.endanflug(F, d, o.pts, r, S.set, zh, ring, mc, .7), Q = [10, 20, 30, 40, 50, 60].filter(e => e <= a.bis && e > ring), f50 = h => f0(Math.ceil(h / 10) * 10);
  const L = lage(r), warn = risiken(x), ab = (e, t) => e.ab ? `${t} ab etwa ${f0(e.ab.e)} km vor dem Ziel aus ${f0(Math.round(e.ab.da / 10) * 10)} m` : `${t} reicht die gerechnete Arbeitshöhe nirgends`;
  $('wbAus').hidden = false; $('wbAus').innerHTML = `<div class="cols"><div><h2>Endanflug</h2><div class="row" style="align-items:end;margin-bottom:12px"><label class="f"><span>Zielhöhe in m</span><input type="number" id="wbZh" min="0" max="5000" step="10" value="${q.v}" style="width:120px"></label><label class="f"><span>Bezug</span><select id="wbZr"><option value="msl"${q.ref === 'msl' ? ' selected' : ''}>über NN</option><option value="agl"${q.ref === 'agl' ? ' selected' : ''}>über Platz</option>${q.ref ? '' : '<option value="" selected>bitte wählen</option>'}</select></label>${eig ? '<button data-zauto>Vorgabe wiederherstellen</button>' : ''}</div>
    <p class="sm ${!eig && q.q !== 'daten' ? '' : 'mut'}">${eig ? 'Von dir eingetragen.' : q.q === 'daten' ? 'Aus den Aufgabendaten.' : q.q === 'streit' ? '<b>Daten und Text nennen verschiedene Höhen.</b> Eingesetzt ist die größere aus dem Text, bitte prüfen.' : q.q === 'text' ? `<b>Aus Text erkannt, bitte prüfen.</b>${q.mehr ? ' Der Text nennt mehrere Höhen, eingesetzt ist die erste.' : ''}` : '<b>Keine Zielhöhe gefunden.</b> Angenommen sind 200 m über Platz.'}${q.ref ? '' : ' Der Bezug steht nicht dabei. Bis du wählst, gilt die sichere Annahme über Platz.'} Der Platz liegt auf ${f0(platz)} m, die Zielhöhe gilt ${ring ? `am Rand des Zielkreises (${f1(ring)} km)` : 'an der Ziellinie'}.</p>
    <p><b>${ab(a, 'Mit der Polare')}${a.ab ? `, gegen ${hm(a.ab.t)} Uhr` : ''}.</b> ${ab(b, 'Vorsichtig gerechnet')}.${a.frei != null && a.frei < Math.min(300, zh - platz) ? ` <b>Das Gelände kommt dem Gleitweg bei ${f0(a.freiAt)} km bis auf ${f0(Math.max(0, a.frei))} m nahe.</b>` : ''}</p>
    <table><thead><tr><th>Noch bis zum Ziel</th><th>Nötige Höhe über NN</th><th>Vorsichtig</th></tr></thead><tbody>${Q.map(e => `<tr><td>${e} km</td><td>${f50(a.bei(e))} m</td><td>${f50(b.bei(e))} m</td></tr>`).join('')}</tbody></table><p class="sm mut" style="margin-top:8px">${esc(S.set.type)}, ${f0(S.set.wl)} kg/m², MacCready ${f1(mc)} m/s aus dem Steigen am Ende, ${f0(a.v)} km/h, Gleitzahl ${f0(a.gz)} ohne Wind. Wind nach ${NAMES[F.model]}, ohne Auf- und Abwinde. Vorsichtig heißt 70 % der Gleitzahl.</p></div>
    <div><h2>Wetter während der Aufgabe</h2>${warn.length ? `<ul>${warn.map(w => `<li><b>${esc(w.z)}</b> ${esc(w.t)}</li>`).join('')}</ul>` : '<p>Regen, Gewitterneigung und starker Wind sind in den Modellen am Wettbewerbsort unauffällig.</p>'}<p>Einigkeit der Modelle am Platz: ${agree(x.c)}. Nutzbare Thermik ${x.c.ok ? `${hm(x.c.from)} bis ${hm(x.c.to)} Uhr` : 'keine'}, schwächste Stelle auf der Aufgabe ${f1(r.minC)} m/s bei Kilometer ${f0(r.minAt)}.${tight(r)}</p>
    <h2 style="margin-top:22px">Luftraum und Landefelder</h2><p>${Luft.da && (!fern() || Luft.eigen) ? S.set.air ? /^ Rund/.test(L) ? '' : 'Auf der gerechneten Route begrenzt kein gesperrter Luftraum die Arbeitshöhe.' : 'Lufträume sind nicht eingerechnet.' : 'Für dieses Gebiet fehlen Luftraumdaten.'}${L}</p>${/Landewiesen/.test(L) ? '' : '<p>Die Rechnung ist unterwegs auf keine eingetragene Landewiese angewiesen.</p>'}<p class="sm mut">${WB.luft?.cid === wbM.c && WB.luft.a ? 'Gerechnet mit der Luftraumdatei des Wettbewerbs.' : 'Gerechnet mit openAIP, nicht mit der Luftraumdatei des Wettbewerbs.'} NOTAM fehlen.</p></div></div>`;
}
$('lead').addEventListener('click', e => { if (e.target.closest('[data-aend]')) $('wbInhalt').scrollIntoView(); }); $('nWb').onclick = wbAn; $('nBr').onclick = wbAus;
$('wbC').onchange = e => { wbM.c = e.target.value || null; wbM.k = String(wbKs()[0]?.id || ''); wbKlasse(); }; $('wbKl').onchange = e => { wbM.k = e.target.value; wbKlasse(); }; $('wbT').onchange = e => wbTag(e.target.value);
$('wbS').onsubmit = e => { e.preventDefault(); wbListe($('wbQ').value.trim()); }; $('wbNeu').onclick = () => wbKlasse(true);
$('wbK').onclick = async e => { const k = e.target.closest('[data-kop]'); if (k) { try { await navigator.clipboard.writeText(k.dataset.kop); k.textContent = 'Kopiert'; } catch { k.textContent = 'Bitte von Hand markieren'; } } else if (e.target.closest('[data-wbneu]')) { if (wbM.c === BSP) wbM.c = wbM.k = null; wbListe(''); } };
const luftK = async e => { if (e.target.closest('[data-luft]')) $('wbLf').click(); else if (e.target.closest('[data-luftweg]')) { try { delete localStorage.sfwWbLuft; } catch {} WB.luft = null; await wbLuft(wbSeq); show(); } };
$('wbLf').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', {fatal: true}).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } const vor = WB.luft; if (wbLuftNimm(t, f.name, true)) { try { localStorage.sfwWbLuft = JSON.stringify({cid: wbM.c, name: f.name, text: t}); } catch {} } else if (vor?.a) { WB.luft = vor; $('wbSt').textContent = LFW.leer; return; } show(); };
$('wbInhalt').addEventListener('change', e => { if (e.target.id !== 'wbAuf') return; const m = /^(\d+):(\d+)/.exec(e.target.value); if (m) wbM.auf[WB.T.id] = +m[1] + m[2] / 60; else delete wbM.auf[WB.T.id]; wbSave(); show(); });
$('wbInhalt').addEventListener('click', e => { if (e.target.closest('[data-aufauto]')) { delete wbM.auf[WB.T.id]; wbSave(); show(); } });
$('wbInhalt').addEventListener('click', luftK); $('wbAus').addEventListener('click', luftK);
$('wbInhalt').onclick = e => { if (e.target.closest('[data-gelesen]')) { delete wbM.gesehen[WB.T.id]; wbM.gesehen[WB.T.id] = W_.merk(WB.T); WB.neu = []; wbSave(); show(); } };
$('wbAus').onchange = e => { if (!['wbZh', 'wbZr'].includes(e.target.id)) return; const v = Math.min(5000, Math.max(0, Math.round(+$('wbZh').value || 0))); wbM.hoehe[WB.T.id] = {v, ref: $('wbZr').value || null, q: 'eigen'}; wbSave(); show(); };
$('wbAus').onclick = e => { if (e.target.closest('[data-zauto]')) { delete wbM.hoehe[WB.T.id]; wbSave(); show(); } };
setInterval(() => { if (WB.alt && !WB.lade && !document.hidden && wbM.c !== BSP && wbC() && wbKl() && wbC().end_date >= wbHeute() && (!WB.hand || WB.T?.datum === wbHeute()) && !['wbZh', 'wbZr'].includes(document.activeElement?.id)) wbKlasse(true); }, 300000);

let fro = null, lw = 0, lb = 0; const ro = new ResizeObserver(() => { const wb = $('band').clientWidth; if (wb && wb !== lb && cur) { lb = wb; tagband(); } const w = $('chart').clientWidth; if (w && w !== lw && cur) { lw = w; const x = dayX(); if (x) chart(x, cur.point); } }); ro.observe($('chart')); ro.observe($('band'));
load(); airReady.then(() => { if (cur) show(); });
/* Einstellungen auf ein anderes Gerät mitnehmen */
$('share').onclick = async () => {
  const b = new TextEncoder().encode(JSON.stringify({place: S.place, task: S.task, mode: S.mode, set: S.set, own: S.own, off: S.off})), u = location.origin + location.pathname + LINK + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({title: 'Segelflug Wetterfenster', url: u}); else { await navigator.clipboard.writeText(u); $('syncI').textContent = 'Link kopiert. Öffne ihn auf dem anderen Gerät, dann gelten dort dieselben Einstellungen.'; } }
  catch (e) { if (e.name !== 'AbortError') { $('syncI').textContent = 'Kopieren nicht möglich. Link: ' + u; } }
};
if (linked) $('syncI').textContent = 'Einstellungen aus dem Link übernommen.';
/* ---------- Flugbuch: Prognose vor dem Flug festhalten, Ergebnis danach dazulegen. Liegt nur auf diesem Mac, siehe daten/flugbuch.py ---------- */
let fbL = null, fbF = '', fbKz = ''; try { fbKz = localStorage.sfwKz || ''; } catch {} const fbDa = new Set(), fbFrag = new Set();
const FBF = {vorbei: 'Der Tag ist vorbei, eine Prognose lässt sich nicht nachträglich eintragen.', speichern: 'Der Eintrag ließ sich nicht speichern.', server: 'Das Flugbuch läuft nur in der App auf dem Mac. Starte sie mit ./start.command neu.'};
async function fbApi(weg, o) { let a; try { const r = await fetch(`api/fb/${weg}`, o ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(o)} : undefined); if (!r.ok) throw 0; a = await r.json(); } catch { throw Error('server'); } if (a.fehler) throw Error(a.fehler); return a; }
const fbHeute = () => new Date().toLocaleDateString('sv-SE'), fbZeit = (tag, h, tz) => Date.parse(tag + 'T00:00:00Z') / 1000 + (h - Daten.offset(tag, tz || 'Europe/Berlin')) * 3600, slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
function fbEintrag(art, gruppe, pts, namen, km, sw, best, grenze, mehr = {}) { // sw: alle durchgerechneten Abflugzeiten, damit sich später die tatsächliche vergleichen lässt
  const P = cur.point, d = fieldDay(), Fs = cur.all || cur.fields, init = Object.fromEntries(Object.entries(P.models).map(([m, q]) => [m, q.init])), set = art === 'wettbewerb' || mehr.eigen ? ohneM() : S.set, w = r => ({ok: r.ok, km: +r.km.toFixed(1), kmh: r.ok ? +r.v.toFixed(1) : null, an: r.ok ? +r.t.toFixed(2) : null, minC: +r.minC.toFixed(2), mon: Math.round(r.mon || 0)});
  return {art, gruppe, tag: S.day, grenze, platz: {name: P.name || S.place.name, lat: P.lat, lon: P.lon, tz: P.tz || null}, modellstand: {gerechnet: P.generated, init}, einstellung: {...set, ab: S.off}, strecke: {namen, pts: pts.map(p => [+p[0].toFixed(5), +p[1].toFixed(5)]), km: +km.toFixed(1)}, modelle: cur.fields.map(F => F.model), rechnung: best ? {ab: best.t0, je: best.r.map(w)} : null, sweep: (sw || []).map(x => [x.t0, ...x.r.map(w)]), tageswerte: tagWerte(), kennwerte: Flugbuch.kennwerte(Fs, d, pts, P, S.day), ...mehr, schluessel: JSON.stringify([P.generated, init, set, S.off, pts, mehr]), felder: Flugbuch.felder(Fs, d)};
}
async function fbSchreib(o) { if (fbDa.has(o.gruppe + o.schluessel)) return true; fbDa.add(o.gruppe + o.schluessel); try { o.verlauf = await Daten.schenkel(o.platz, o.platz.tz, o.strecke.pts, o.tag, o.modellstand.gerechnet).catch(() => null); await fbApi('prognose', o); fbF = ''; return true; } catch (e) { fbDa.delete(o.gruppe + o.schluessel); fbF = FBF[e.message] || FBF.speichern; return false; } }
function fbWett(T, o) { // am Wettbewerbstag von selbst, sobald die Aufgabe mit aktuellem Wetter gerechnet ist
  if (!S.live || wbM.c === BSP || T.status === 'cancelled' || T.datum < fbHeute() || fieldDay() < 0) return; const c = wbC(), kl = wbKl();
  fbSchreib(fbEintrag('wettbewerb', `ss-${slug(T.id)}`, o.pts, T.route.map(p => p.name), o.km, o.sw, o.x, fbZeit(T.datum, wbOff(T) ?? 12, cur.point.tz), {aufgabe: {id: String(T.id), version: T.version ?? null, wettbewerb: c.name, klasse: kl?.type || null, aat: !!T.aat, offen: wbOff(T) ?? null, km: T.dist ? T.dist / 1000 : null}}));
}
function fbPlan(q) { // im freien Flug mit jedem gespeicherten Plan
  if (!S.live || S.day < fbHeute()) return Promise.resolve(null); const n = planWerte(q.pts, q.eigen);
  return fbSchreib(fbEintrag('frei', `frei-${S.day}-${slug(pid(S.place))}`, q.pts, q.namen, q.km, n.sw, schnell(n.sw, n.f), fbZeit(S.day, n.v.abf?.von ?? 11, cur.point.tz), q.eigen ? {eigen: true} : {}));
}
async function fbLade(neu) { // Liste lesen und offene Wertungen nachsehen. Bis zur endgültigen Wertung, höchstens drei Wochen lang, je Aufgabe einmal pro Sitzung
  try { fbL = await fbApi('liste'); fbF = ''; } catch (e) { fbL = null; fbF = FBF[e.message] || FBF.server; return fbZeig(); } fbZeig(); let da = false; const alt = tagVor(fbHeute(), 21);
  for (const g of Flugbuch.paare(fbL)) { const id = g.p.aufgabe?.id, w = g.e.soaringspot; if (g.p.art !== 'wettbewerb' || !id || g.p.tag > fbHeute() || !neu && (g.p.tag < alt || w?.status === 'official' && (!fbKz || w.eigen) || fbFrag.has(id + fbKz))) continue; fbFrag.add(id + fbKz);
    try { const r = await fetch(`api/ss/wertung?${new URLSearchParams({id, kz: fbKz})}`), a = await r.json(); if (a.fehler) throw Error(a.fehler); if (!a.gestartet) continue; const {stand: _, ...werte} = a; await fbApi('ergebnis', {gruppe: g.gruppe, quelle: 'soaringspot', werte}); da = true; } catch (e) { fbF = WBF[e.message] || WBF.dienst; break; } }
  if (da) try { fbL = await fbApi('liste'); } catch {} if (da || fbF) fbZeig();
}
async function fbIgc(o) { // gelesenen Flug dem Tag zuordnen, wenn er im Umkreis des Platzes begann
  if (!fbL) try { fbL = await fbApi('liste'); } catch { return 0; } let n = 0;
  for (const g of Flugbuch.paare(fbL)) if (g.p.tag === o.date && Core.dist(o.ort, [g.p.platz.lat, g.p.platz.lon]) < 40) try { await fbApi('ergebnis', {gruppe: g.gruppe, quelle: 'igc', werte: {km: o.km ?? null, kmh: o.v ?? null, steigen: o.climb ?? null, kreisanteil: o.share ?? null, hoch: o.hoch ?? null, stunden: o.dur, gewertet: !!o.w, hinweis: o.why || null}}); n++; } catch {} return n;
}
const ZIEL = {ja: 'im Ziel', aussen: 'außengelandet', motor: 'Motor benutzt'};
function fbZeig() {
  const L = fbL ? Flugbuch.paare(fbL) : [], fertig = g => g.e.soaringspot || g.e.igc?.kmh || g.e.eingabe, F = L.filter(g => g.rechtzeitig && fertig(g)), W = F.filter(g => g.p.art === 'wettbewerb' && g.e.soaringspot), z = (v, k = 0) => v == null ? '–' : k ? f1(v) : f0(v), offen = document.activeElement?.closest?.('#fb form'); if (offen) return; // nicht unter den Fingern neu zeichnen
  const zeile = g => { const p = g.p, e = g.e, w = e.soaringspot, i = e.igc, m = e.eingabe, k = p.kennwerte || {}, v = (p.rechnung?.je || []).map(x => x.kmh).filter(x => x != null), aus_ = m ? m.ziel !== 'ja' && ZIEL[m.ziel] : w?.eigen && !w.eigen.ziel && 'nicht im Ziel', ist = m?.kmh ?? (aus_ ? null : w?.eigen?.ziel ? w.eigen.kmh : i?.kmh), weit = m?.km ?? w?.eigen?.km ?? i?.km, aus = w ? 100 * (1 - w.imZiel / w.gestartet) : null;
    return `<details class="fbz" data-g="${esc(g.gruppe)}"><summary>${esc(datum(p.tag))}${p.tag.slice(0, 4) === fbHeute().slice(0, 4) ? '' : ' ' + p.tag.slice(0, 4)}, ${esc(p.aufgabe?.wettbewerb || p.platz.name)}, ${f0(p.strecke.km)} km: ${v.length ? `gerechnet ${f0(Math.min(...v))} km/h` : 'nicht zu schaffen gerechnet'}, ${aus_ || (ist != null ? `geflogen ${f0(ist)} km/h` : m ? ZIEL[m.ziel] : fertig(g) ? 'Ergebnis da' : p.tag > fbHeute() ? 'Flug steht noch bevor' : 'Ergebnis fehlt')}</summary>
    <div style="overflow-x:auto"><table><thead><tr><th></th><th>Prognose</th><th>Ergebnis</th></tr></thead><tbody><tr><td>Schnitt km/h</td><td>${v.length ? sp1(v) : '–'}</td><td>${z(ist)}</td></tr><tr><td>Strecke km</td><td>${f0(p.strecke.km)}</td><td>${z(weit)}</td></tr>${w ? `<tr><td>Mitte der Klasse km/h</td><td></td><td>${z(w.median)}</td></tr><tr><td>Nicht im Ziel</td><td></td><td>${w.gestartet - w.imZiel} von ${w.gestartet} (${f0(aus)} %)</td></tr>` : ''}<tr><td>Steigen m/s</td><td>${z(k.steigen, 1)}</td><td>${i?.steigen != null ? z(i.steigen, 1) + ' (im Kreis)' : '–'}</td></tr><tr><td>Arbeitshöhe über Grund m</td><td>${z(k.hoehe)}</td><td></td></tr><tr><td>Wind km/h</td><td>${z(k.wind)}</td><td></td></tr><tr><td>Wolkenschirm %</td><td>${z(k.schirm)}</td><td></td></tr><tr><td>Unterschied der Modelle beim Steigen m/s</td><td>${z(k.streuung, 1)}</td><td></td></tr></tbody></table></div>
    <p class="sm mut">Prognose gespeichert ${uhrT(p.gespeichert)}, Wetterdaten von ${uhrT(p.modellstand.gerechnet)}, Rechenversion ${esc(p.rechenversion)}${g.n > 1 ? `, ${g.n} Fassungen, gezeigt ist ${g.rechtzeitig ? 'die letzte vor dem Abflug' : 'die letzte'}` : ''}.${g.rechtzeitig ? '' : ' <b>Erst nach der Abflugzeit gespeichert, zählt deshalb nicht für die Auswertung.</b>'}${w ? ` Wertung ${w.status === 'official' ? 'endgültig' : 'noch vorläufig'}, abgerufen ${uhrT(w.gespeichert)}.${fbKz && !w.eigen ? ` Das Kennzeichen ${esc(fbKz)} steht nicht in dieser Wertung.` : ''}` : ''}${i ? ` Flugdatei zugeordnet${i.gewertet || w || m?.kmh ? '' : ', der Schnitt enthält die Wartezeit vor dem Abflug'}${i.hinweis ? `, eingeschränkt auswertbar: ${esc(i.hinweis)}` : ''}.` : ''}${m?.notiz ? ` Notiz: ${esc(m.notiz)}` : ''}</p>
    ${p.tag <= fbHeute() ? `<form data-fbf><div class="row" style="align-items:end"><label class="f"><span>Ausgang</span><select name="ziel">${Object.entries(ZIEL).map(([a, b]) => `<option value="${a}"${m?.ziel === a ? ' selected' : ''}>${b}</option>`).join('')}</select></label><label class="f"><span>Schnitt km/h</span><input name="kmh" type="number" min="20" max="250" step="0.1" value="${m?.kmh ?? ''}" style="width:110px"></label><label class="f"><span>Strecke km</span><input name="km" type="number" min="1" max="2000" step="0.1" value="${m?.km ?? ''}" style="width:110px"></label><label class="f"><span>Notiz</span><input name="notiz" maxlength="200" value="${esc(m?.notiz ?? '')}"></label><button>Ergebnis speichern</button></div></form>` : ''}</details>`; };
  const auf = new Set([...document.querySelectorAll('#fb .fbz[open]')].map(x => x.dataset.g));
  $('fb').innerHTML = `<p>Die App hebt jede Prognose vor dem Flug unverändert auf und stellt sie danach dem Ergebnis gegenüber. Alles bleibt auf diesem Mac.</p>
    <div class="cols"><div><h3>Im Wettbewerb</h3><ul><li>Vor dem Abflug mit frischen Wetterdaten die Aufgabe einmal unter „Wettbewerbstag“ öffnen.</li><li>Danach nichts. Die Wertung holt die App von SoaringSpot, wenn du diese Seite öffnest.</li></ul></div><div><h3>Im freien Flug</h3><ul><li>Am Vorabend oder am Morgen die Strecke als Plan speichern.</li><li>Danach die IGC-Datei unten laden oder das Ergebnis hier eintragen.</li></ul></div></div>
    <form id="fbK" class="row" style="align-items:end;margin-bottom:14px"><label class="f"><span>Dein Wettbewerbskennzeichen</span><input name="kz" maxlength="4" autocapitalize="characters" value="${esc(fbKz)}" style="width:110px"></label><button>Merken</button>${L.some(g => g.p.art === 'wettbewerb') ? '<button type="button" data-fbneu>Wertungen neu holen</button>' : ''}</form>
    ${fbF ? `<p class="warn" role="status"><b>${esc(fbF)}</b></p>` : ''}${L.length ? `<p><b>${F.length} ${F.length === 1 ? 'Tag' : 'Tage'} mit Prognose und Ergebnis</b>, davon ${W.length} ${W.length === 1 ? 'Wertungstag' : 'Wertungstage'}. Ab etwa 40 Wertungstagen lässt sich prüfen, ob eine niedrige Arbeitshöhe viele Außenlandungen ankündigt.</p>${L.map(zeile).join('')}` : fbL ? '<p>Noch keine Prognose gespeichert.</p>' : ''}`;
  for (const x of document.querySelectorAll('#fb .fbz')) if (auf.has(x.dataset.g)) x.open = true;
}
const sp1 = v => { const a = f0(Math.min(...v)), b = f0(Math.max(...v)); return a === b ? a : `${a} bis ${b}`; };
$('fb').addEventListener('submit', async e => { e.preventDefault(); const f = e.target, q = new FormData(f), zahl = k => q.get(k) === '' ? null : +q.get(k); document.activeElement?.blur();
  if (f.id === 'fbK') { fbKz = String(q.get('kz')).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); try { localStorage.sfwKz = fbKz; } catch {} return fbLade(); }
  try { await fbApi('ergebnis', {gruppe: f.closest('[data-g]').dataset.g, quelle: 'eingabe', werte: {ziel: q.get('ziel'), kmh: zahl('kmh'), km: zahl('km'), notiz: String(q.get('notiz')).trim() || null}}); } catch (x) { fbF = FBF[x.message] || FBF.speichern; return fbZeig(); } fbLade(); });
$('fb').addEventListener('click', e => { if (e.target.closest('[data-fbneu]')) fbLade(true); });
/* Eigene Flüge: nur die Kennzahlen bleiben, und nur auf diesem Gerät */
const igcF = f => f.why ? null : 100 * f.vn / Core.perf({...S.set, pf: 100}).v(f.climb);
function igcShow() {
  const L = S.igc; $('igcDel').hidden = !L.length; const fs = L.map(igcF).filter(v => v != null && isFinite(v)), m = fs.length ? Math.round(Core.median(fs)) : 0, set = Math.min(130, Math.max(70, 5 * Math.round(m / 5)));
  $('igcOut').innerHTML = !L.length ? '' : `<div style="overflow-x:auto"><table><thead><tr><th>Flug</th><th>Strecke km</th><th>Schnitt km/h</th><th>Steigen m/s</th><th>Kreisanteil</th><th>Faktor</th></tr></thead><tbody>${L.map(f => { const v = igcF(f); return `<tr><td>${esc(f.date.split('-').reverse().join('.'))}${f.type ? ` <small class="mut">${esc(f.type)}</small>` : ''}</td>${f.km ? `<td>${f0(f.km)}</td><td>${f0(f.v)} <small class="mut">${schnittT(f)}</small></td><td>${f1(f.climb)}</td><td>${f0(f.share * 100)} %</td>` : '<td>–</td><td>–</td><td>–</td><td>–</td>'}<td>${v == null ? `<small>${esc(f.why)}</small>` : f0(v) + ' %'}</td></tr>`; }).join('')}</tbody></table></div>`
    + (fs.length ? `<p style="margin-top:12px"><b>Median ${m} % aus ${fs.length} ${fs.length === 1 ? 'Flug' : 'Flügen'}</b> für ${esc(S.set.type)} mit ${f0(S.set.wl)} kg/m². ${fs.length < 5 ? 'Ab fünf Flügen wird der Wert belastbarer.' : ''}</p><button id="igcSet" data-v="${set}">Leistungsfaktor ${set} % übernehmen</button>` : '<p style="margin-top:12px">Noch kein auswertbarer Streckenflug dabei.</p>');
}
/* Eigene Flüge aus WeGlide, siehe daten/weglide.py */
const WGF = {schluessel_form: 'Der gespeicherte Schlüssel sieht unvollständig aus. Lege ihn mit dem Befehl unten noch einmal ab.', abgelehnt: 'WeGlide lehnt die Abfrage ab. Prüfe, ob der Schlüssel noch gültig ist, und lege ihn sonst neu ab.', schluesselbund: WBF.schluesselbund, kontingent: 'Für heute sind die Abrufe bei WeGlide aufgebraucht. Schon geladene Flüge gehen weiter, sonst morgen wieder oder die IGC-Datei von Hand wählen.', nicht_da: 'Diesen Flug gibt es bei WeGlide nicht mehr.', nutzer_form: 'Das ist keine Nutzernummer. Gemeint ist die Zahl am Ende der Adresse deines Profils.', offline: 'WeGlide ist nicht erreichbar. Prüfe die Internetverbindung.', dienst: 'WeGlide hat anders geantwortet als erwartet. Wähle die IGC-Datei solange von Hand.', server: 'Der Abruf läuft nur in der App auf dem Mac. Starte sie mit ./start.command neu.'};
async function wgHol(weg, q, post) { let o; try { const r = await fetch(`api/wg/${weg}${post ? '' : '?' + new URLSearchParams(q)}`, post ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(q)} : undefined); if (!r.ok) throw 0; o = await r.json(); } catch { throw Error('server'); } if (o.fehler) throw Error(o.fehler); return o; }
async function igcNimm(text, w) { // derselbe Flug ersetzt seine alte Auswertung, die mit Wertung geht vor
  const o = Igc.evaluate(text, w), ort = o.ort, i = S.igc.findIndex(x => x.date === o.date && Math.abs(x.dur - o.dur) < .01); if (!w && S.igc[i]?.w) return {o: S.igc[i], ort, zu: 0}; const zu = await fbIgc(o); for (const k of ['ort', 'von', 'bis']) delete o[k]; if (i < 0) S.igc.push(o); else S.igc[i] = o; return {o, ort, zu}; }
/* Abflug und Ankunft aus der Wertung von SoaringSpot, damit die Wartezeit vor dem Abflug nicht im Schnitt steckt. suche: Platzname, falls der Wettbewerb noch nicht geöffnet war (dauert oft über eine Minute) */
async function igcWertung(o, kz, suche) {
  if (!kz) return null; const nah = c => { const l = c._embedded?.[REL + 'location']; return c.start_date <= o.date && c.end_date >= o.date && l && Number.isFinite(l.latitude) && Core.dist([l.latitude * 180 / Math.PI, l.longitude * 180 / Math.PI], o.ort) < 30; }, hol = async (weg, q) => { const r = await (await fetch(`api/ss/${weg}?${new URLSearchParams(q)}`)).json(); if (r.fehler) throw Error(r.fehler); return r; };
  let L = [...WB.L, ...(wbM.zuletzt || [])].filter(nah); if (!L.length && suche) L = (await hol('wettbewerbe', {q: suche})).wettbewerbe.filter(nah); L = L.filter((c, i) => L.findIndex(x => x.id === c.id) === i);
  for (const c of L) for (const k of c._embedded?.[REL + 'classes'] || []) for (const a of (await hol('klasse', {id: k.id})).aufgaben.filter(a => a.task_date === o.date)) {
    const e = (await hol('wertung', {id: a._links.self.href.split('/').pop(), kz})).eigen, off = Daten.offset(o.date, c.time_zone || 'Europe/Berlin') * 3600, s = t => { const m = /T(\d\d):(\d\d):(\d\d)/.exec(t || ''); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] - off : null; }, ab = s(e?.abflug);
    if (ab != null && ab > o.von && ab < o.bis) return {ab, an: e.ziel ? s(e.ankunft) : null, km: e.km || null, kmh: e.ziel ? e.kmh : null}; // Kennzeichen gibt es mehrfach, deshalb muss der Abflug in diesen Flug fallen
  } return null;
}
const schnittT = o => o.w === 'ziel' ? 'gewertet' : o.w ? 'ab Abflug, nicht im Ziel' : 'inklusive Wartezeit';
const wgWetter = (tag, ort) => { const i = DEMOS.findIndex(q => (q.tag ? q.tag === tag : q.von <= tag && tag <= q.bis) && Core.dist([q.lat, q.lon], ort) < 40); return i >= 0 ? {live: false, demo: i} : S.live && cur?.list.some(x => x.day === tag) && Core.dist(homeP(), ort) < 40 ? {live: true, demo: 0} : null; }; // liegt für Tag und Ort eine Rechnung auf dem Mac?
let wgTag = '', wgN = 0; const wgText = (f, o) => `<b>${f.platz ? `${esc(f.platz)}: ` : ''}${o.km ? `${f0(o.km)} km, ${f0(o.v)} km/h (${schnittT(o)}), ${f1(o.climb)} m/s im Kreis` : esc(o.why)}.</b>`;
function wgZeig(fk, text = '') {
  const cmd = 'security add-generic-password -U -a "$USER" -s segelflug-weglide -w', K = fk && ['schluessel_fehlt', 'schluessel_form', 'abgelehnt'].includes(fk);
  $('wgK').innerHTML = !fk ? text : `<div class="hin"><h2>${fk === 'schluessel_fehlt' ? 'Einmalig nötig: dein Schlüssel von WeGlide' : fk === 'nutzer_fehlt' ? 'Einmalig nötig: deine Nutzernummer' : 'Der Flug ließ sich nicht holen'}</h2>${WGF[fk] || !K && fk !== 'nutzer_fehlt' ? `<p>${WGF[fk] || WGF.dienst}</p>` : ''}${K ? `<ol><li>Öffne <a href="https://www.weglide.org" target="_blank" rel="noopener">weglide.org</a>, dort Profil, Einstellungen, Erweitert, API-Key. Lege einen Schlüssel an und kopiere ihn.</li><li>Kopiere diesen Befehl, füge ihn im Programm Terminal ein und drücke Enter:<code>${esc(cmd)}</code><button data-kop="${esc(cmd)}">Befehl kopieren</button></li><li>Terminal fragt zweimal nach dem Passwort. Füge beide Male den Schlüssel ein und drücke Enter. Zu sehen ist dabei nichts.</li><li>Komm hierher zurück und hole den Flug noch einmal.</li></ol><p>Der Schlüssel liegt danach nur im Schlüsselbund deines Macs. Schicke ihn niemandem, auch nicht im Chat.</p>` : ''}${['nutzer_fehlt', 'nutzer_form'].includes(fk) ? '<form id="wgN" class="row" style="align-items:end"><label class="f"><span>Nutzernummer oder Adresse deines Profils</span><input name="nutzer" required></label><button>Merken</button></form>' : ''}</div>`;
}
async function wgLade(tag, neu) {
  const my = ++wgN; wgTag = tag; wgZeig(null, '<p role="status">Flug wird bei WeGlide gesucht …</p>'); try {
    const L = (await wgHol('tag', {tag, ...(neu ? {neu: 1} : {})})).fluege; if (my !== wgN) return; if (!L.length) return wgZeig(null, `<p role="status"><b>Für ${esc(datum(tag))}${tag.slice(0, 4)} steht bei WeGlide kein Flug von dir.</b> Hast du ihn gerade erst hochgeladen, drücke noch einmal auf „Flug aus WeGlide holen“.</p>`);
    const T = [], D = []; let zu = 0, wo = null; for (const f of L.slice(0, 5)) { const s = await wgHol('spur', {id: f.id}); if (my !== wgN) return; let r; try { r = await igcNimm(s); } catch { D.push({t: 'Eine Flugspur ist nicht lesbar.'}); continue; } zu += r.zu; wo ||= wgWetter(r.o.date, r.ort); D.push({f, s, o: r.o, t: wgText(f, r.o)}); }
    fertig(''); async function fertig(zusatz) { S.igc.sort((a, b) => b.date.localeCompare(a.date)); save(); igcShow(); show(); if (zu) await fbLade(); if (my !== wgN) return; const T = D.map(d => d.t);
    wgZeig(null, `<div role="status"><p>Geladen für ${esc(datum(tag))}${tag.slice(0, 4)}. ${T.join(' ')}</p><p>${zu ? 'Prognose und Ergebnis stehen oben im Flugbuch. ' : 'Eine vor dem Flug gespeicherte Prognose gibt es für diesen Tag nicht. '}${wo ? '' : 'Auch Wetter liegt für diesen Tag und Ort nicht auf dem Mac, deshalb siehst du nur die Auswertung des Fluges.'.replace(/^Auch Wetter/, zu ? 'Wetter' : 'Auch Wetter')}</p>${wo ? `<button data-wgw='${JSON.stringify({...wo, tag})}'>Rückschau mit dem Wetter dieses Tages</button>` : ''}${zusatz ? `<p class="sm mut">${zusatz}</p>` : ''}</div>`); }
    if (!D.some(d => d.o && d.o.km && !d.o.w)) return; await fertig('Abflug und Ankunft werden bei SoaringSpot gesucht. Das kann über eine Minute dauern, du kannst solange weiterarbeiten.');
    let z = 'Bei SoaringSpot steht für diesen Flug keine Wertung. Der Schnitt enthält deshalb die Wartezeit vor dem Abflug.'; for (const d of D) if (d.o?.km && !d.o.w) try { const roh = Igc.evaluate(d.s), w = await igcWertung(roh, fbKz || (await wgHol('kennzeichen', {id: d.f.id})).kz, d.f.platz); if (my !== wgN) return; if (w) { const r = await igcNimm(d.s, w); d.o = r.o; d.t = wgText(d.f, r.o); zu += r.zu; z = ''; } } catch { z = 'Die Wertung bei SoaringSpot ließ sich nicht abrufen. Der Schnitt enthält deshalb die Wartezeit vor dem Abflug.'; }
    if (my === wgN) await fertig(z);
  } catch (e) { if (my === wgN) wgZeig(e.message); }
}
$('wgF').tag.max = fbHeute(); $('wgF').onsubmit = e => { e.preventDefault(); wgLade($('wgF').tag.value, wgTag === $('wgF').tag.value); };
$('wgK').addEventListener('submit', async e => { e.preventDefault(); try { await wgHol('nutzer', {nutzer: new FormData(e.target).get('nutzer')}, true); } catch (x) { return wgZeig(x.message); } wgLade(wgTag, true); });
$('wgK').onclick = async e => { const k = e.target.closest('[data-kop]'), w = e.target.closest('[data-wgw]'); if (k) { try { await navigator.clipboard.writeText(k.dataset.kop); k.textContent = 'Kopiert'; } catch { k.textContent = 'Bitte von Hand markieren'; } } if (w) { const o = JSON.parse(w.dataset.wgw); S.live = o.live; S.demo = o.demo; S.day = o.tag; S.ph = 'px'; await load(); scrollTo({top: 0}); } };
$('igcB').onclick = () => $('igcFile').click(); $('igcDel').onclick = () => { S.igc = []; $('igcMsg').textContent = ''; save(); igcShow(); show(); };
$('igcFile').onchange = async e => {
  const bad = [], F = [...e.target.files]; e.target.value = ''; let n = 0, zu = 0;
  for (const f of F) { $('igcMsg').textContent = `Werte Flug ${++n} von ${F.length} aus …`; await new Promise(r => setTimeout(r)); try { const text = new TextDecoder('latin1').decode(await f.arrayBuffer()), w = await igcWertung(Igc.evaluate(text), fbKz).catch(() => null); zu += (await igcNimm(text, w)).zu; } catch { bad.push(f.name); } }
  S.igc.sort((a, b) => b.date.localeCompare(a.date)); $('igcMsg').textContent = bad.length ? `Nicht lesbar: ${bad.join(', ')}` : `${F.length} ${F.length === 1 ? 'Datei' : 'Dateien'} ausgewertet.${zu ? ` ${zu} ${zu === 1 ? 'Flug' : 'Flüge'} im Flugbuch ergänzt.` : ''}`; save(); igcShow(); show(); if (zu) fbLade();
};
$('igcOut').onclick = e => { const b = e.target.closest('#igcSet'); if (b) { S.set.pf = +b.dataset.v; vals(); load(); $('igcMsg').textContent = `Leistungsfaktor steht jetzt auf ${S.set.pf} %.`; } };
igcShow();
}
