'use strict';
/* Wettbewerbstag: Aufgabe von SoaringSpot lesen, Vorgaben aus Daten und Anmerkungen sammeln, Sektoren, Abflug, Zieldistanz bei Sektorenaufgaben (AAT) und Endanflug.
   Feldbeschreibung: http://download.naviter.com/soaringspot/api/api-reference.html (Winkel im Bogenmaß, Strecken in m, Zeiten in Ortszeit des Wettbewerbs) */
const Wettbewerb = (() => {
  const C = typeof Core !== 'undefined' ? Core : require('./core.js'), G = 180 / Math.PI, FT = .3048;
  const PUFFER = 5 / 60;   // h über der Mindestzeit, damit eine etwas zu schnelle Rechnung nicht zu früh ins Ziel führt
  const REIH = 35, ZAEH = 1.2, UMWEG = 2; // ab 20 % mehr Zeit je Kilometer gilt eine Stelle als schwierig, ab 2 Minuten Gewinn in jedem Modell lohnt ein Umweg
  const VORTEIL = .03;     // so viel schneller muss eine ungleiche Nutzung der Sektoren in beiden Modellen sein
  const GUT = .97;         // Abflugzeiten bis 3 % unter dem besten Schnitt gelten als gleich gut
  const num = v => { if (v == null || v === '') return null; const n = +v; return Number.isFinite(n) ? n : null; }, pos = v => { const n = num(v); return n > 0 ? n : null; }, ja = v => v === true || v === 'true';
  const uhrz = s => { const m = /T(\d\d):(\d\d)/.exec(s || ''); return m && +m[1] + +m[2] ? +m[1] + m[2] / 60 : null; }; // SoaringSpot schreibt 00:00, solange keine Zeit eingetragen ist

  function punkt(o) { return {name: String(o.name || 'Punkt'), typ: o.type || 'none', i: num(o.point_index) ?? 0, lat: num(o.latitude) * G, lon: num(o.longitude) * G, elev: num(o.elevation), stil: o.oz_type || 'unknown', r1: num(o.oz_radius1) || 0, r2: num(o.oz_radius2) || 0, a1: (num(o.oz_angle1) || 0) * G, a2: (num(o.oz_angle2) || 0) * G, a12: (num(o.oz_angle12) || 0) * G, maxh: pos(o.oz_max_altitude), linie: ja(o.oz_line), frei: ja(o.oz_move), multi: ja(o.multiple_start)}; }
  function lies(j, xml) { // j: Aufgabe als JSON, xml: Aufgabendatei oder null, wenn noch keine Wendepunkte eingetragen sind
    const D = xml ? new DOMParser().parseFromString(xml, 'application/xml') : null, r = D && !D.querySelector('parsererror') ? D.documentElement : null;
    const kind = (e, k) => e ? [...e.children].find(c => c.tagName === k) : null, x = k => kind(r, k)?.textContent?.trim() || null, w = kind(r, 'warning'), wv = k => pos(kind(w, k)?.textContent), f = k => x(k) ?? j?.[k] ?? null;
    const P = [...kind(r, 'task_points')?.children || []].map(e => punkt(Object.fromEntries([...e.children].map(c => [c.tagName, c.textContent.trim()])))).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) && (p.lat || p.lon)).sort((a, b) => a.i - b.i);
    const typen = P.some(p => p.typ === 'start'), weg = P.filter(p => !['takeoff', 'landing', 'marker'].includes(p.typ)); let hat = false;
    const route = typen ? weg.filter(p => p.typ !== 'start' || !hat && (hat = true)) : weg, dauer = pos(f('task_duration'));
    return {id: String(f('id') ?? j?._links?.self?.href?.split('/').pop() ?? ''), datum: f('task_date'), nr: num(f('task_number')), status: f('result_status'), typ: f('task_type') || 'unknown', name: f('task_name'),
      dist: pos(f('task_distance')), dmin: pos(f('task_distance_min')), dmax: pos(f('task_distance_max')), dauer, aat: !!dauer && (f('task_type') === 'assigned_area' || route.some(p => p.frei)), offen: uhrz(f('no_start')), eintritt: ja(f('start_on_entry')), qnh: pos(f('qnh')),
      notes: f('notes'), info: f('info'), fuss: f('footnote'), aus: (x('excluded_airspaces') || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean), tag: x('tag'), starts: P.filter(p => p.typ === 'start').length, zufall: f('task_type') === 'random_order' || ja(x('random_waypoints')),
      warn: {maxH: wv('max_altitude'), zielMin: wv('min_finish_altitude'), zielMax: (v => v < 9999 ? v : null)(wv('max_finish_altitude')), startH: wv('start_altitude'), startV: wv('start_ground_speed')}, takt: pos(x('start_time_interval')), taktN: pos(x('start_time_interval_count')),
      version: num(x('task_version')), log: [...kind(r, 'changelog')?.children || []].map(l => ({v: num(kind(l, 'version')?.textContent), t: kind(l, 'notes')?.textContent?.trim() || '', am: kind(l, 'updated_at')?.textContent?.trim()})), geaendert: x('updated_at'), route};
  }

  /* Anmerkungen lesen. Zu jedem Wert gehört das letzte Stichwort davor in derselben Zeile, sonst das erste danach.
     Das ist eine Lesehilfe, kein Verstehen: Die Fundstelle steht immer dabei */
  const WORT = [['bereit', /startbereit\w*|grid(?:ding|ded)?\b|aufstellung/i], ['launch', /(?:first|erster?)\s+(?:launch|start|take-?off|schlepp)\b|launch(?:ing|es)?\b|(?:schlepp|start)beginn/i], ['landung', /letzte\s+landung|last\s+landing|späteste\w*|sonnenuntergang|sunset|land(?:ing)?\s+(?:by|before)/i], ['briefing', /(?:re-?)?briefing/i],
    ['release', /ausklink\w*|release\w*|schlepphöhe\w*|tow(?:ing)?\b/i], ['gate', /startlinie|start\s*line|(?:start\s*)?gate|abflug(?:linie|öffnung|freigabe)|(?:line|abflug)\s+(?:is\s+)?(?:opens?|offen|öffnet)/i], ['ziel', /finish\w*|ziel\w*|\w*anflug\w*|arrival|ankunft\w*/i], ['start', /\bstart\w*|abflug\w*|departure/i]];
  const ALLE = new RegExp(WORT.map(([k, r]) => `(?<${k}>${r.source})`).join('|'), 'gi');
  const ZAHL = "\\d{1,2}[.,' ]\\d{3}|\\d{2,5}", ganz = s => +s.replace(/[.,' ]/g, '');
  function text(T) {
    const o = [], zeilen = [T.notes, T.info, T.fuss].filter(Boolean).join('\n').replace(/<[^>]+>/g, ' ').split(/\r?\n|;\s/).map(s => s.trim()).filter(Boolean);
    for (const z of zeilen) {
      const K = [...z.matchAll(ALLE)].map(m => ({i: m.index, k: Object.keys(m.groups).find(k => m.groups[k])})), thema = i => (K.filter(q => q.i <= i).at(-1) || K[0])?.k, nimm = (k, v, rest) => o.push({k, v, z: z.length > 170 ? z.slice(0, 167) + '…' : z, ...rest});
      for (const m of z.matchAll(new RegExp(`(?<![\\d.,])(${ZAHL})\\s*(m|ft|meter|feet|fuß)(?![\\w/²])[\\s(]*(a?msl|ü\\.?\\s?nn|nn|qnh(?!\\D{0,3}\\d)|agl|aal|gnd|qfe|über\\s+(?:grund|platz)|above\\s+(?:ground|field|airfield))?`, 'gi'))) {
        const vor = z.slice(Math.max(0, m.index - 16), m.index), t = thema(m.index), wert = ganz(m[1]) * (/^f/i.test(m[2]) ? FT : 1), ref = m[3] ? /msl|nn|qnh/i.test(m[3]) ? 'msl' : 'agl' : null;
        if (/(^|\s)[-−–]\s?$/.test(vor)) continue; // „Min -100 m“ ist ein Abzug, keine Höhe
        if (!ref && /(radius|ring|kreis|linie|line|circle|cylinder|zylinder|länge|length)\W{0,4}$/i.test(vor)) { if (t === 'ziel') nimm('zielR', wert / 1000); continue; }
        if (t === 'ziel') nimm('zielH', wert, {ref}); else if (t === 'start' || t === 'gate') nimm('startH', wert, {ref});
      }
      for (const m of z.matchAll(/(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)\s*km\b(?!\s*\/)/gi)) if (thema(m.index) === 'ziel') nimm('zielR', +m[1].replace(',', '.'));
      for (const m of z.matchAll(/(?<![\d.,])(\d{2,3})\s*(km\/h|kmh|kph|kts?|knots)\b/gi)) if (['start', 'gate'].includes(thema(m.index))) nimm('startV', +m[1] * (/^k(t|n)/i.test(m[2]) ? 1.852 : 1));
      for (const m of z.matchAll(/(?<![\d.,:])([01]?\d|2[0-3])([:.])([0-5]\d)(?![\d:]|\s*k?m\b|\.\d|\s*mhz)\s*(utc|z\b)?/gi)) {
        if (m[2] === '.' && +m[3] <= 12 && z[m.index + m[1].length + 3] === '.') continue; // Datum wie 13.07.
        const t = thema(m.index); if (t && !['ziel', 'release'].includes(t)) nimm('t_' + t, +m[1] + m[3] / 60, {utc: !!m[4]});
      }
      for (const m of z.matchAll(/(?<!\d)([01]\d|2[0-3])([0-5]\d)\s*(uhr|lt|loc(?:al)?|h|utc|z)\b/gi)) { const t = thema(m.index); if (t && !['ziel', 'release'].includes(t)) nimm('t_' + t, +m[1] + m[2] / 60, {utc: /^(utc|z)$/i.test(m[3])}); }
      for (const m of z.matchAll(/(?<!\d)1[1-3]\d[.,]\d{2,3}(?!\d)/g)) nimm('freq', m[0].replace(',', '.'));
      for (const m of z.matchAll(/qnh\D{0,3}(\d{3,4})(?!\d)/gi)) if (+m[1] > 900 && +m[1] < 1100) nimm('qnh', +m[1]);
    }
    const da = new Set(); return o.filter(q => { const s = [q.k, typeof q.v === 'number' ? q.v.toFixed(2) : q.v, q.ref, q.utc].join(); return !da.has(s) && da.add(s); });
  }

  const hm = t => { const m = Math.round(t * 60); return `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`; }, f0 = x => Math.round(x).toLocaleString('de-DE'), km = x => x.toLocaleString('de-DE', {maximumFractionDigits: 1}), hr = r => r === 'msl' ? 'über NN' : r === 'agl' ? 'über Platz' : ', Bezug nicht genannt';
  function vorgaben(T) { // je Zeile: Werte mit Herkunft; streit, wenn Daten und Text nicht zusammenpassen
    const X = text(T), Z = T.route.at(-1), o = [], zeile = (n, daten, k, zeig, nah, pflicht) => {
      const L = k ? X.filter(q => q.k === k) : [], gleich = q => daten != null && !q.utc && q.ref !== 'agl' && Math.abs(q.v - daten) <= nah, W = [...(daten == null ? [] : [{t: zeig({v: daten, ref: 'msl', d: true}), q: 'daten', auch: L.some(gleich)}]), ...L.filter(q => !gleich(q)).map(q => ({t: zeig(q), q: 'text', z: q.z}))];
      const streit = daten != null && L.some(q => !q.utc && q.ref !== 'agl' && !gleich(q)); if (W.length || pflicht) o.push({n, w: W, streit});
    }, zeit = q => `${hm(q.v)}${q.utc ? ' UTC' : ' Uhr'}`, hoch = q => `${f0(q.v)} m ${hr(q.ref)}`.replace(' ,', ',');
    zeile('Startbereitschaft', null, 't_bereit', zeit, 0, true); zeile('Erster Start', null, 't_launch', zeit); zeile('Abflugöffnung', T.offen, 't_gate', zeit, .02, true); zeile('Weitere Startzeit', null, 't_start', zeit); zeile('Briefing', null, 't_briefing', zeit);
    zeile('Höchste Abflughöhe', T.warn.startH, 'startH', hoch, 5); zeile('Höchstes Tempo beim Abflug', T.warn.startV && T.warn.startV * 3.6, 'startV', q => `${f0(q.v)} km/h über Grund`.replace(' über Grund', q.d ? ' über Grund' : ''), 2);
    zeile('Zielkreis', Z && !Z.linie && Z.r1 ? Z.r1 / 1000 : null, 'zielR', q => `Radius ${km(q.v)} km`, .1); zeile('Mindesthöhe im Ziel', T.warn.zielMin, 'zielH', hoch, 5, true); zeile('Höchste Höhe im Ziel', T.warn.zielMax, null, hoch); zeile('Höchste Flughöhe', T.warn.maxH, null, hoch);
    zeile('Mindestzeit', T.dauer, null, q => `${hm(q.v / 3600)} Std.`); zeile('QNH', T.qnh, 'qnh', q => `${Math.round(q.v)} hPa`, 1); zeile('Funk', null, 'freq', q => `${q.v.replace('.', ',')} MHz`); zeile('Späteste Landung', null, 't_landung', zeit);
    if (T.takt) o.push({n: 'Startintervall', w: [{t: `${km(T.takt / 60)} Minuten${T.taktN ? `, ${T.taktN} Mal` : ''}`, q: 'daten'}]});
    if (/PEV/i.test(T.tag || '')) { const g = k => new RegExp(k + '=(\\d+)', 'i').exec(T.tag)?.[1]; o.push({n: 'Start mit Ereignistaste (PEV)', w: [{t: `Wartezeit ${g('PEVWaitTime') || '?'} Minuten, Startfenster ${g('PEVStartWindow') || '?'} Minuten`, q: 'daten'}]}); }
    if (T.aus.length) o.push({n: 'Für diese Aufgabe ausgenommene Lufträume', w: [{t: T.aus.join(', '), q: 'daten'}]});
    return o;
  }
  function starthoehe(T, platz) { // kleinste genannte Abflughöhe über NN; ohne Bezug gilt sie als über NN, außer das läge am oder unter dem Platz (agl?)
    const L = [...(T.warn.startH ? [{v: T.warn.startH, q: 'daten', ref: 'msl'}] : []), ...text(T).filter(q => q.k === 'startH').map(q => ({v: q.v + (q.ref === 'agl' ? platz : 0), q: 'text', ref: q.ref || (q.v < platz + 150 ? 'agl?' : null)})).map(q => q.ref === 'agl?' ? {...q, v: q.v + platz} : q)]; return L.sort((a, b) => a.v - b.v)[0] || null;
  }
  function zielhoehe(T) { // {v, ref, q}: ref null, wenn der Text den Bezug nicht nennt
    const L = text(T).filter(q => q.k === 'zielH'); if (T.warn.zielMin) { const h = Math.max(...L.filter(q => q.ref !== 'agl').map(q => q.v), 0); return h > T.warn.zielMin + 5 ? {v: Math.round(h), ref: 'msl', q: 'streit'} : {v: Math.round(T.warn.zielMin), ref: 'msl', q: 'daten'}; } return L.length ? {v: Math.round(L[0].v), ref: L[0].ref, q: 'text', mehr: L.length > 1} : null;
  }

  // Sektoren. Die Mittellinie zeigt zum Wendepunkt, der Sektor liegt dahinter
  const kurs = (p, q) => (Math.atan2((q[1] - p[1]) * Math.cos((p[0] + q[0]) / 2 / G), q[0] - p[0]) * G + 360) % 360, LL = p => [p.lat, p.lon], ab = (a, b) => Math.abs((a - b + 540) % 360 - 180);
  function mitte(R, i) { // Richtung, in der der Sektor vom Punkt aus liegt
    const p = LL(R[i]), v = R[i - 1] && kurs(LL(R[i - 1]), p), n = R[i + 1] && kurs(LL(R[i + 1]), p), s = R[i].stil;
    if (s === 'fixed') return (R[i].a12 + 180) % 360; if (s === 'next' && n != null) return n; if (s === 'previous' && v != null) return v; if (s === 'start' && i) return kurs(LL(R[0]), p);
    if (v == null || n == null) return v ?? n ?? 0; const x = Math.sin(v / G) + Math.sin(n / G), y = Math.cos(v / G) + Math.cos(n / G); return Math.hypot(x, y) < .02 ? (v + 90) % 360 : (Math.atan2(x, y) * G + 360) % 360;
  }
  const drin = (p, m, r, b) => r <= p.r2 && ab(b, m) <= p.a2 + .01 || r >= p.r2 && r <= p.r1 && ab(b, m) <= p.a1 + .01;
  function umriss(R, i) { // Linien und Flächen für die Karte als Punktlisten
    const p = R[i], c = LL(p), m = mitte(R, i); if (!p.r1) return []; if (p.linie) return [{linie: true, p: [C.move(c, m - 90, p.r1 / 1000), C.move(c, m + 90, p.r1 / 1000)]}];
    const bogen = (r, a) => { const n = Math.max(6, Math.ceil(a / 6)), o = []; for (let k = -n; k <= n; k++) o.push(C.move(c, m + a * k / n, r / 1000)); return o; }, o = [], voll = p.a1 >= 179.5;
    if (p.a1) o.push({p: voll ? bogen(p.r1, 180) : [...bogen(p.r1, p.a1), ...(p.r2 ? bogen(p.r2, p.a1).reverse() : [c])]}); if (p.r2 && p.a2 && !(voll && p.a2 >= 179.5)) o.push({p: p.a2 >= 179.5 ? bogen(p.r2, 180) : [...bogen(p.r2, p.a2), c]}); return o;
  }
  function form(p) { if (!p.r1) return 'ohne Angabe'; if (p.linie) return `Linie, ${km(2 * p.r1 / 1000)} km breit`; const a = x => x >= 179.5 ? 'Kreis' : `Sektor ${f0(2 * x)}°`; return `${a(p.a1)}, Radius ${p.r2 && p.a1 < 179.5 && !p.a2 ? `${km(p.r2 / 1000)} bis ` : ''}${km(p.r1 / 1000)} km${p.r2 && p.a2 ? `, innen ${a(p.a2)} ${km(p.r2 / 1000)} km` : ''}`; }

  // Durchrechnen ab der Abflugöffnung alle 15 Minuten
  function sweep(Fs, d, pts, set, offen) {
    const o = [], a = Math.max(9, offen ?? 9), Z = [a]; for (let t = Math.ceil(a * 4 + .01) / 4; t <= 17; t += .25) Z.push(t); for (const t0 of Z) o.push({t0, r: Fs.map(F => C.fly(F, d, pts, t0, set, true))}); return o;
  }
  const sc = x => Math.min(...x.r.map(r => r.v)), spaet = x => Math.max(...x.r.map(r => r.t));
  function abflug(sw, bis) { // bester Abflug und die Zeiten daneben, die fast gleich gut sind
    const ok = x => x.r.every(r => r.ok && r.t <= bis); let k = -1; sw.forEach((x, i) => { if (ok(x) && (k < 0 || sc(x) > sc(sw[k]) + .05)) k = i; }); if (k < 0) return null;
    let a = k, b = k; const gut = x => ok(x) && sc(x) >= GUT * sc(sw[k]); while (sw[a - 1] && gut(sw[a - 1])) a--; while (sw[b + 1] && gut(sw[b + 1])) b++; let l = k; while (sw[l + 1] && ok(sw[l + 1])) l++; const w = sw[l + 1], n = w?.r.findIndex(r => !r.ok || r.t > bis);
    return {x: sw[k], von: sw[a].t0, bis: sw[b].t0, letzter: sw[l].t0, danach: w && {t0: w.t0, m: n, r: w.r[n]}};
  }

  /* Sektorenaufgabe: ein Regler s schiebt die Wendepunkte in allen Sektoren gemeinsam vom kürzesten (0) zum weitesten Weg (1).
     Gesucht ist je Modell das s, bei dem die Flugzeit die Mindestzeit plus Puffer trifft. Der Vorschlag nimmt das kürzere der Modelle */
  function felder(R) {
    return R.map((p, i) => {
      if (!i || i === R.length - 1 || !p.r1 || p.linie) return null; const c = LL(p), m = mitte(R, i), L = [];
      for (let k = 0; k <= 12; k++) for (let b = 0; b < (k ? 72 : 1); b++) { const r = p.r1 * k / 12; if (!k ? p.r2 && !p.a2 : !drin(p, m, r, b * 5)) continue; L.push(C.move(c, b * 5, r / 1000)); } if (!L.length) return null;
      const weg = (q, v, n) => C.dist(v, q) + C.dist(q, n); return {L, weg};
    });
  }
  function lage(R, F, s, plus, quer) { // Wendepunkte bei Reglerstellung s; plus: je Sektor tiefer oder flacher, quer: seitlich versetzt in Anteilen des Radius
    const pts = R.map(LL), P = F.P ||= [0, 1].map(e => { const q = R.map(LL); for (let n = 0; n < 4; n++) F.forEach((f, i) => { if (!f) return; let b = null, bw = 0; for (const x of f.L) { const w = f.weg(x, q[i - 1], q[i + 1]); if (b == null || (e ? w > bw + 1e-6 : w < bw - 1e-6)) { b = x; bw = w; } } q[i] = b; }); return q; });
    F.forEach((f, i) => { if (!f) return; const a = P[0][i], b = P[1][i], e = Math.min(1, Math.max(0, s + (plus?.[i] || 0))); let z = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]; if (quer?.[i]) z = C.move(z, mitte(R, i) + 90, quer[i] * R[i].r1 / 1000); let n = null, nw = 1e9; for (const x of f.L) { const w = C.dist(x, z); if (w < nw) { nw = w; n = x; } } const r = R[i], abst = C.dist(LL(r), z) * 1000; pts[i] = drin(r, mitte(R, i), abst, kurs(LL(r), z)) ? z : n; }); return pts;
  }
  const laenge = p => p.slice(1).reduce((s, q, i) => s + C.dist(p[i], q), 0);
  function aat(Fs, d, R, set, offen, bis, dauer) {
    const F = felder(R), N = 12, t = dauer / 3600, soll = t + PUFFER, zeiten = []; for (let z = Math.max(9, offen ?? 9), k = 0; z <= 17; z = Math.ceil(z * 4 + .01) / 4) zeiten[k++] = z;
    const loese = (plus, quer, Z) => { // beste Abflugzeit für eine Art, die Sektoren zu nutzen
      const S = []; let best = null; const V = []; for (let k = 0; k <= N; k++) { const pts = lage(R, F, k / N, plus, quer); S.push({pts, km: laenge(pts), sw: Z.map(t0 => ({t0, r: Fs.map(f => C.fly(f, d, pts, t0, set, false))}))}); }
      Z.forEach((t0, z) => {
        const je = Fs.map((_, m) => { let k = -1; for (let i = 0; i <= N; i++) { const r = S[i].sw[z].r[m]; if (r.ok && r.t <= bis && r.dur <= soll && (k < 0 || S[i].km >= S[k].km)) k = i; } const r0 = S[0].sw[z].r[m];
          if (k < 0) return r0.ok && r0.t <= bis ? {s: 0, art: 'lang', km: S[0].km, v: S[0].km / r0.dur} : null; const a = S[k].sw[z].r[m]; if (k === N) return {s: 1, art: a.dur < t ? 'kurz' : 'passt', km: S[N].km, v: S[N].km / Math.max(t, a.dur)};
          const b = S[k + 1].sw[z].r[m], f = b.ok && b.t <= bis && b.dur > a.dur ? Math.min(1, (soll - a.dur) / (b.dur - a.dur)) : 0, km = S[k].km + f * (S[k + 1].km - S[k].km), dur = a.dur + f * ((b.dur || a.dur) - a.dur); return {s: (k + f) / N, art: dur < t ? 'ende' : 'passt', km, v: km / Math.max(t, dur)}; });
        if (je.some(x => !x)) return; const v = Math.min(...je.map(x => x.v)); V[z] = v; if (!best || v > best.v + .05) best = {v, z, t0, je};
      });
      if (!best) return {S, best}; const s = Math.min(...best.je.map(x => x.s)), pts = lage(R, F, s, plus, quer), x = {t0: best.t0, r: Fs.map(f => C.fly(f, d, pts, best.t0, set, true))}, km = laenge(pts);
      return {S, V, best, pts, km, x, plus, quer, v: x.r.map(r => r.ok && r.t <= bis ? km / Math.max(t, r.dur) : 0)}; // v: am vorgeschlagenen Weg selbst geflogen, je Modell
    };
    const G0 = loese(null, null, zeiten), o = {min: G0.S[0].km, max: G0.S[N].km, t, soll}; if (!G0.best) return {...o, geht: false, pts: G0.S[0].pts, sw: sweep(Fs, d, G0.S[0].pts, set, offen)};
    // Varianten: einen Sektor tiefer oder flacher als die anderen, oder seitlich versetzt. Nur Abflüge bis 30 Minuten um den besten
    const nah = zeiten.filter(z => Math.abs(z - G0.best.t0) <= .51), I = F.map((f, i) => f ? i : -1).filter(i => i >= 0).slice(0, 5), L = []; let W = null;
    for (const i of I) { if (I.length > 1) for (const e of [-.5, .5]) L.push({i, art: e > 0 ? 'tiefer' : 'flacher', plus: {[i]: e}}); for (const e of [-.5, .5]) L.push({i, art: 'seitlich', quer: {[i]: e}}); }
    for (const q of L) { const g = loese(q.plus, q.quer, nah); if (!g.best || !g.v.every(Boolean)) continue; const plus = Math.min(...g.v) / Math.min(...G0.v) - 1, alle = g.v.every((v, m) => v >= G0.v[m]); if (!W || (alle && !W.alle) || alle === W.alle && plus > W.plus) W = {...g, i: q.i, art: q.art, plus, alle}; }
    const nimm = !!W && G0.v.every(Boolean) && W.alle && W.plus >= VORTEIL, g = nimm ? W : G0; let a = G0.best.z, e = a; const gut = z => G0.V[z] >= GUT * G0.best.v; while (gut(a - 1)) a--; while (gut(e + 1)) e++; let za = zeiten[a], ze = zeiten[e];
    if (nimm) { a = e = g.best.z; const ok = z => g.V[z] >= GUT * g.best.v; while (ok(a - 1)) a--; while (ok(e + 1)) e++; za = nah[a]; ze = nah[e]; }
    return {...o, geht: true, je: g.best.je, t0: g.best.t0, von: za, bis: ze, pts: g.pts, km: g.km, x: g.x, varianten: L.length, variante: nimm ? {i: W.i, art: W.art, ende: G0.best.je.map((q, m) => q.art === 'ende' ? {m, km: q.km} : null).filter(Boolean)} : null, vorteil: W ? {plus: W.plus, alle: W.alle, i: W.i, art: W.art, kmh: Math.min(...W.v) - Math.min(...G0.v)} : null, tiefe: R.map((p, i) => F[i] && {i, km: C.dist(LL(p), g.pts[i]), kurs: kurs(LL(p), g.pts[i])})};
  }

  /* Schwierige Stellen: Abschnitte, die in einem Modell deutlich mehr Zeit je Kilometer kosten als die Aufgabe im Mittel oder in denen keine nutzbare Thermik steht.
     Je Schritt von höchstens 8 km, das Wetterfeld selbst hat rund 30 km Maschenweite. Kleinere Lücken sind damit nicht zu sehen */
  function schwer(rs, pts, set) {
    const P = C.perf(set), ecken = pts.reduce((o, p, i) => (i && o.push(o.at(-1) + C.dist(pts[i - 1], p)), o), [0]), roh = [];
    rs.forEach((r, m) => {
      const S = r.log.map((q, i) => { const v = r.log[i - 1], ds = q[0] - (v ? v[0] : 0), dt = q[1] - (v ? v[1] : r.t - r.dur), good = q[3] === q[9]; return {a: q[0] - ds, b: q[0], t: q[1] - dt, ds, dt, je: dt / ds, st: q[2], h: q[9], top: q[8], z: q[5], w: ds / dt - (good ? P.v(q[2]) : P.vg), good, p: [q[6], q[7]]}; });
      const mit = C.median(S.map(s => s.je)), ms = C.median(S.map(s => s.st)), mh = C.median(S.map(s => s.h)); let c = null;
      for (const s of S) { const lang = s.je > ZAEH * mit, flag = !s.good || lang; if (!flag) { c = null; continue; }
        if (!c) roh.push(c = {m, a: s.a, t: s.t, min: 0, st: 9, h: 1e5, w: 0, ds: 0, gleit: 0, deckel: 0, p: [], ms, mh}); c.b = s.b; c.t1 = s.t + s.dt; c.min += (s.dt - s.ds * mit) * 60; c.st = Math.min(c.st, s.st); c.h = Math.min(c.h, s.h); c.w += s.w * s.ds; c.ds += s.ds; if (!s.good) c.gleit += s.ds; if (s.good && s.top - s.h > 150) c.deckel += s.ds; c.p.push(s.p); }
    });
    const L = []; for (const q of roh.sort((x, y) => x.a - y.a)) { q.w /= q.ds; const v = L.find(o => q.a < o.b + 1 && q.b > o.a - 1); if (v) { v.je.push(q); v.a = Math.min(v.a, q.a); v.b = Math.max(v.b, q.b); if (q.p.length > v.p.length) v.p = q.p; } else L.push({a: q.a, b: q.b, p: q.p, je: [q]}); }
    for (const o of L) { o.min = Math.max(...o.je.map(q => q.min)); o.gleit = Math.max(...o.je.map(q => q.gleit)); o.modelle = new Set(o.je.map(q => q.m)).size; o.leg = Math.max(1, ecken.findIndex(e => e > (o.a + o.b) / 2)); }
    return L.filter(o => o.min >= 1 || o.gleit).sort((x, y) => y.gleit - x.gleit || y.min - x.min).slice(0, 4).sort((x, y) => x.a - y.a);
  }
  /* Reihungen bei viel Wind und flacher Thermik: Wind in km/h ab 35 mal Thermikhöhe in km (Magazin segelfliegen 4-2022, S. 28).
     Näherung mit dem Mittelwind, Drehung mit der Höhe und Inversion fehlen. Gibt [Windstärke, Zugrichtung in Grad] oder null */
  function reihung(w) { if (!w || !(w[0] > 0)) return null; const h = (w[1] - w[4]) / 1000, s = Math.hypot(w[2], w[3]); return h >= .5 && s >= REIH * h ? [s, (Math.atan2(w[2], w[3]) * 180 / Math.PI + 360) % 360] : null; }
  function reihungen(Fs, d, rs, pts) {
    const ecken = pts.reduce((o, p, i) => (i && o.push(o.at(-1) + C.dist(pts[i - 1], p)), o), [0]), L = [];
    rs.forEach((r, m) => { let c = null, vor = 0; for (const q of r.log) { const x = reihung(C.at(Fs[m], d, q[1], q[6], q[7])), leg = Math.max(1, ecken.findIndex(e => e > (vor + q[0]) / 2)); if (!x) c = null; else { if (!c || c.leg !== leg) L.push(c = {m, leg, a: vor, n: 0, s: 0, x: 0, y: 0}); c.b = q[0]; c.n++; c.s += x[0]; c.x += Math.sin(x[1] * Math.PI / 180); c.y += Math.cos(x[1] * Math.PI / 180); } vor = q[0]; } });
    return L.map(q => { const zug = (Math.atan2(q.x, q.y) * 180 / Math.PI + 360) % 360, k = kurs(pts[q.leg - 1], pts[q.leg]), w = Math.abs((zug - k + 90 + 360) % 180 - 90); return {m: q.m, leg: q.leg, a: q.a, b: q.b, s: q.s / q.n, zug, winkel: w}; }).filter(q => q.b - q.a >= 14);
  }
  /* Umwege: je Schenkel ein zusätzlicher Punkt bei 30, 50 oder 70 % des Wegs, bis 30 km seitlich. Es gilt der Gewinn im ungünstigeren Modell */
  function umwege(Fs, d, pts, t0, set) {
    const dauer = p => Fs.map(F => { const r = C.fly(F, d, p, t0, set); return r.ok ? r.dur * 60 : null; }), B = dauer(pts); if (B.some(x => x == null)) return null; const L = [];
    for (let i = 1; i < pts.length; i++) {
      const D = C.dist(pts[i - 1], pts[i]), k = kurs(pts[i - 1], pts[i]); if (D < 40) continue; const V = [];
      for (const f of [.3, .5, .7]) for (const o of [-30, -20, -10, 10, 20, 30]) { if (Math.abs(o) > D * .3) continue; const m = C.move([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f], k + 90, o), p = [...pts.slice(0, i), m, ...pts.slice(i)], T = dauer(p); if (T.some(x => x == null)) continue; V.push({i, f, o, m, mehr: C.dist(pts[i - 1], m) + C.dist(m, pts[i]) - D, plus: Math.min(...T.map((x, q) => B[q] - x)), je: T.map((x, q) => B[q] - x), seite: ((k + (o > 0 ? 90 : 270)) % 360)}); }
      if (!V.length) continue; const b = V.reduce((a, q) => q.plus > a.plus ? q : a), zehn = V.filter(q => Math.abs(q.o) === 10); L.push({i, D, best: b, lohnt: b.plus >= UMWEG, zehn: zehn.length ? Math.max(...zehn.map(q => q.plus)) : null});
    }
    const W = L.filter(q => q.lohnt); let ges = null; if (W.length) { const p = []; pts.forEach((q, i) => { const w = W.find(x => x.i === i); if (w) p.push(w.best.m); p.push(q); }); const T = dauer(p); if (T.every(x => x != null)) ges = {pts: p, plus: Math.min(...T.map((x, q) => B[q] - x)), mehr: W.reduce((s, q) => s + q.best.mehr, 0)}; }
    return {L, ges};
  }

  /* Endanflug rückwärts vom Ziel: Polare des Flugzeugs, Fahrt nach MacCready mc, Wind des Modells, ohne Auf- und Abwinde.
     zh: Zielhöhe über NN am Rand des Zielkreises. Gibt die nötige Höhe je Entfernung und den Punkt, ab dem die gerechnete Arbeitshöhe reicht */
  function endanflug(F, d, pts, r, set, zh, ring, mc, gf = 1) { // gf: Anteil der Polare, mit dem gerechnet wird
    const P = C.perf(set), L = r.log, ges = L.at(-1)[0]; let v = 0, bw = 1e9; for (let x = 70; x <= 230; x++) { const w = (mc + P.sink(x)) / x; if (w < bw) { bw = w; v = x; } }
    const ecke = [0]; for (let i = 1; i < pts.length; i++) ecke.push(ecke[i - 1] + C.dist(pts[i - 1], pts[i])); let h = zh, frei = 1e9, freiAt = 0, ab = null, zu = false; const T = F.terrain, o = [{e: 0, h, hi: 0}], tief = P.sink(v) / gf;
    for (let i = L.length - 1; i > 0; i--) {
      const q = L[i], a = L[i - 1][0], e = ges - q[0], ds = q[0] - a, l = Math.max(1, ecke.findIndex(x => x >= q[0] - .1)), k = kurs(pts[l - 1], pts[l]) / G, w = C.at(F, d, Math.min(q[1], F.h0 + F.nh - 1), q[6], q[7]) || [0, 0, 0, 0], al = w[2] * Math.sin(k) + w[3] * Math.cos(k), cr = w[2] * Math.cos(k) - w[3] * Math.sin(k), g = al + Math.sqrt(Math.max(0, v * v - cr * cr)); if (g < 25) break;
      h += Math.max(0, ds - Math.max(0, ring - e)) / g * 3600 * tief; const E = e + ds, p = L[i - 1], c = T ? C.cell(T, p[6], p[7]) : -1, hi = c >= 0 ? T.hi[c] * 20 : 0; if (!zu && E > ring && h - hi < frei) { frei = h - hi; freiAt = E; }
      if (!zu) { if (p[3] >= h) ab = {e: E, h, t: p[1], da: p[3]}; else zu = true; } o.push({e: E, h, hi}); if (E > 90) break;
    }
    const bei = e => { const i = o.findIndex(q => q.e >= e); if (i < 1) return null; const a = o[i - 1], b = o[i]; return a.h + (b.h - a.h) * (e - a.e) / (b.e - a.e); }; return {v, gz: v / 3.6 / tief, bei, ab, frei: ab ? frei : null, freiAt, bis: o.at(-1).e};
  }

  /* Änderungen: verglichen wird, was der Pilot zuletzt bestätigt hat */
  const merk = T => ({v: T.version, st: T.status, d: T.dauer, o: T.offen, n: [T.notes, T.info, T.fuss].map(s => (s || '').replace(/\s+/g, ' ').trim()).join('|'), w: T.warn, a: T.aus.join(), t: T.tag || '', p: T.route.map(p => [p.name, +p.lat.toFixed(4), +p.lon.toFixed(4), p.r1, p.r2, Math.round(p.a1), Math.round(p.a2), p.linie, p.stil, Math.round(p.a12)])});
  function unterschied(a, b) {
    const o = [], g = (x, y) => JSON.stringify(x) === JSON.stringify(y); if (!a) return o; if (a.st !== b.st && b.st === 'cancelled') o.push('Die Aufgabe ist abgesagt.');
    const na = a.p.map(p => p[0]), nb = b.p.map(p => p[0]); if (!g(na, nb)) o.push(`Wendepunkte: vorher ${na.join(', ') || 'keine'}, jetzt ${nb.join(', ') || 'keine'}.`); else for (let i = 0; i < a.p.length; i++) { if (!g(a.p[i].slice(1, 3), b.p[i].slice(1, 3))) o.push(`${nb[i]}: andere Koordinaten.`); if (!g(a.p[i].slice(3), b.p[i].slice(3))) o.push(`${nb[i]}: anderer Sektor.`); }
    if (a.d !== b.d) o.push(`Mindestzeit: vorher ${a.d ? hm(a.d / 3600) : 'keine'}, jetzt ${b.d ? hm(b.d / 3600) : 'keine'}.`); if (a.o !== b.o) o.push(`Abflugöffnung: vorher ${a.o == null ? 'keine' : hm(a.o)}, jetzt ${b.o == null ? 'keine' : hm(b.o)}.`);
    const W = {maxH: ['Höchste Flughöhe', 'm'], zielMin: ['Mindesthöhe im Ziel', 'm'], zielMax: ['Höchste Höhe im Ziel', 'm'], startH: ['Höchste Abflughöhe', 'm'], startV: ['Höchstes Tempo beim Abflug', 'km/h']}, z = (k, v) => v == null ? 'keine' : `${f0(k === 'startV' ? v * 3.6 : v)} ${W[k][1]}`; for (const k in W) if (a.w[k] !== b.w[k]) o.push(`${W[k][0]}: vorher ${z(k, a.w[k])}, jetzt ${z(k, b.w[k])}.`);
    if (a.a !== b.a) o.push('Andere ausgenommene Lufträume.'); if (a.t !== b.t) o.push('Andere Startoptionen.'); if (a.n !== b.n) o.push('Die Anmerkungen haben sich geändert.'); if (!o.length && a.v !== b.v) o.push('Neue Version, die hier gezeigten Angaben sind gleich geblieben.'); return o;
  }
  const heute = tz => { try { return new Date().toLocaleDateString('sv-SE', {timeZone: tz}); } catch { return new Date().toLocaleDateString('sv-SE'); } };
  return {lies, text, vorgaben, zielhoehe, starthoehe, mitte, umriss, form, sweep, abflug, aat, schwer, umwege, reihung, reihungen, endanflug, merk, unterschied, laenge, kurs, heute, spaet, sc, LL, GUT, PUFFER};
})();
if (typeof module !== 'undefined') module.exports = Wettbewerb;
