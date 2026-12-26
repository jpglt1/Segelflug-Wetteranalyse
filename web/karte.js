/* Zoomen und Verschieben der SVG-Karten. Linien (data-w), Punkte (data-r) und Beschriftungen (data-m) behalten dabei ihre Größe auf dem Bildschirm. */
const Karte = (() => {
  const MAX = 12, V = new Map();
  const grenze = v => { v.k = Math.min(1, Math.max(1 / MAX, v.k)); v.x = Math.min(v.W * (1 - v.k), Math.max(0, v.x)); v.y = Math.min(v.H * (1 - v.k), Math.max(0, v.y)); };
  function zeige(el) {
    const v = V.get(el); if (!v) return; grenze(v); const k = v.k;
    const g = k * Math.min(1.7, Math.max(1, v.W / (el.clientWidth || v.W))); // auf schmalen Bildschirmen bleibt die Schrift lesbar
    el.setAttribute('viewBox', `${v.x} ${v.y} ${v.W * k} ${v.H * k}`);
    for (const q of el.querySelectorAll('[data-m]')) q.setAttribute('transform', `translate(${q.dataset.m}) scale(${g})`);
    for (const q of el.querySelectorAll('[data-w]')) q.setAttribute('stroke-width', q.dataset.w * g);
    for (const q of el.querySelectorAll('[data-dash]')) q.setAttribute('stroke-dasharray', q.dataset.dash.split(' ').map(x => x * g).join(' '));
    for (const q of el.querySelectorAll('[data-r]')) q.setAttribute('r', q.dataset.r * Math.sqrt(k) * g / k);
    for (const q of el.querySelectorAll('[data-ab]')) q.style.display = k <= +q.dataset.ab ? '' : 'none';
    const ort = el.querySelector('.ort'); if (ort && v.kand) ort.innerHTML = Grund.schrift(v, g, el.clientWidth || v.W);
    el.style.touchAction = k < .999 && v.selbst ? 'none' : 'pan-y'; el.style.cursor = k < .999 ? 'grab' : '';
    const b = v.box; b.querySelector('[data-z=aus]').disabled = k > .999; b.querySelector('[data-z=ein]').disabled = k <= 1 / MAX + 1e-6;
    b.querySelector('[data-z=alles]').disabled = k > .999; b.querySelector('.kt').textContent = `Norden oben, Ausschnitt rund ${rund(v.kx * k)} × ${rund(v.ky * k)} km`;
  }
  const rund = x => x >= 100 ? Math.round(x / 10) * 10 : Math.round(x);
  let warte = new Set(); const bald = el => { if (!warte.size) requestAnimationFrame(() => { const w = warte; warte = new Set(); w.forEach(zeige); }); warte.add(el); };
  function zoom(el, f, px = .5, py = .5) { const v = V.get(el); if (!v) return; const a = v.k, k = Math.min(1, Math.max(1 / MAX, a * f)); v.x += v.W * (a - k) * px; v.y += v.H * (a - k) * py; v.k = k; v.selbst = true; bald(el); }
  function passe(el, r) { // Ausschnitt so, dass das Rechteck [x0, y0, x1, y1] mit Rand ganz sichtbar ist
    const v = V.get(el); if (!v) return; if (!r) { v.x = v.y = 0; v.k = 1; } else {
      const k = Math.min(1, Math.max(.12, 1.24 * Math.max((r[2] - r[0]) / v.W, (r[3] - r[1]) / v.H))); v.k = k; v.x = (r[0] + r[2] - v.W * k) / 2; v.y = (r[1] + r[3] - v.H * k) / 2; }
    v.selbst = false; zeige(el);
  }
  const lage = (el, e) => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  function punkt(el, e) { const v = V.get(el), [a, b] = lage(el, e); return [(v.x + a * v.W * v.k) / v.W, (v.y + b * v.H * v.k) / v.H]; } // Anteil an der ganzen Karte
  function binde(el) {
    const box = document.createElement('div'); box.className = 'karte'; el.before(box); box.append(el);
    box.insertAdjacentHTML('afterbegin', '<div class="kb"><button data-z="ein" aria-label="Karte vergrößern" title="Vergrößern">+</button><button data-z="aus" aria-label="Karte verkleinern" title="Verkleinern">−</button><button data-z="alles" title="Ganze Karte zeigen">Alles</button><button data-z="strecke" title="Strecken ganz ins Bild holen" hidden>Strecke</button></div>'); box.insertAdjacentHTML('beforeend', '<p class="sm mut kt"></p>');
    box.onclick = e => { const z = e.target.dataset?.z; if (!z) return; z === 'ein' ? zoom(el, 1 / 1.6) : z === 'aus' ? zoom(el, 1.6) : passe(el, z === 'strecke' ? V.get(el)?.fit : null); };
    const P = new Map(); let weg = 0, mass = null;
    const stand = () => { const p = [...P.values()]; return p.length < 2 ? [p[0][0], p[0][1], 0] : [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; };
    el.addEventListener('pointerdown', e => { if (e.button) return; if (!P.size) weg = 0; P.set(e.pointerId, [e.clientX, e.clientY]); mass = stand(); });
    addEventListener('pointermove', e => {
      const v = V.get(el); if (!P.has(e.pointerId) || !v) return; P.set(e.pointerId, [e.clientX, e.clientY]); const n = stand(), b = el.getBoundingClientRect(); weg += Math.hypot(n[0] - mass[0], n[1] - mass[1]) + Math.abs(n[2] - mass[2]);
      if (weg < 5 && P.size < 2) return; // Zittern beim Tippen ist noch kein Verschieben
      if (e.pointerType === 'touch' && P.size < 2 && el.style.touchAction !== 'none') { mass = n; return; } // ein Finger scrollt die Seite, bis selbst gezoomt wurde
      v.x -= (n[0] - mass[0]) / b.width * v.W * v.k; v.y -= (n[1] - mass[1]) / b.height * v.H * v.k; if (n[2] && mass[2]) zoom(el, mass[2] / n[2], (n[0] - b.left) / b.width, (n[1] - b.top) / b.height); mass = n; bald(el);
    });
    const los = e => { if (P.delete(e.pointerId) && P.size) mass = stand(); }; addEventListener('pointerup', los); addEventListener('pointercancel', los);
    el.addEventListener('click', e => { if (weg >= 5) { e.stopImmediatePropagation(); weg = 0; } }, true); // Verschieben ist kein Tippen
    el.addEventListener('dblclick', e => { e.preventDefault(); zoom(el, e.shiftKey ? 2 : .5, ...lage(el, e)); });
    el.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(el, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .01), ...lage(el, e)); }, {passive: false});
    let g = 1; el.addEventListener('gesturestart', e => { e.preventDefault(); g = e.scale; }); el.addEventListener('gesturechange', e => { e.preventDefault(); if (P.size) return; zoom(el, g / e.scale, ...lage(el, e)); g = e.scale; }); // Trackpad in Safari
    return box;
  }
  // Nach jedem Zeichnen: neuer Schlüssel setzt den Ausschnitt auf das Rechteck fit, sonst bleibt er stehen
  function setze(el, o) {
    let v = V.get(el); const neu = !v || v.key !== o.key; if (!v) V.set(el, v = {box: binde(el), x: 0, y: 0, k: 1}); Object.assign(v, o);
    v.box.querySelector('[data-z=strecke]').hidden = !o.fit; v.box.hidden = false; neu ? passe(el, o.fit) : zeige(el);
  }
  const leer = el => { const v = V.get(el); if (v) { v.box.hidden = true; v.key = null; } };
  addEventListener('resize', () => { for (const [el, v] of V) if (v.key != null && !v.box.hidden) bald(el); });
  return {setze, leer, passe, punkt, zoom};
})();
