"""Schreibt die Orientierungskarte web/karte-<gebiet>.json: Orte, Straßen, Flüsse, Seen, Grenzen, Küste. Einmalig nötig, danach nur bei geändertem Gebiet.
Quellen: Natural Earth 1:10 Mio (gemeinfrei), GeoNames cities500 (CC BY 4.0). Aufruf: [SEGEL_GEBIET=namibia] python3 daten/karte.py
Koordinaten in 1/1000 Grad, je Linie [Klasse, Länge, Breite, dann Differenzen]."""
import io, json, os, subprocess, zipfile
from gebiet import *
C = os.path.expanduser('~/.cache/segelwetter/karte'); os.makedirs(C, exist_ok=True)
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
A0, A1, O0, O1 = LA0 - .5, lats[-1] + .5, LO0 - .5, lons[-1] + .5
def datei(name, url):
    p = f'{C}/{name}'
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '-m', '300', '-o', p + '.neu', url], check=True); os.rename(p + '.neu', p)
    return p
def ne(name): return [f for f in json.load(open(datei(name + '.geojson', NE + name + '.geojson'), encoding='utf8'))['features'] if f['geometry']]
def teile(g):
    t, c = g['type'], g['coordinates']; return [c] if t == 'LineString' else c if t in ('MultiLineString', 'Polygon') else [r for p in c for r in p]
def linien(F, klasse):
    out = []
    for f in F:
        k = klasse({a.lower(): b for a, b in f['properties'].items()})
        if k is None: continue
        for c in teile(f['geometry']):
            if not any(O0 < p[0] < O1 and A0 < p[1] < A1 for p in c): continue
            if f['geometry']['type'] not in ('Polygon', 'MultiPolygon'):      # Linien am Gebietsrand kürzen
                i = [n for n, p in enumerate(c) if O0 < p[0] < O1 and A0 < p[1] < A1]; c = c[max(0, i[0] - 1):i[-1] + 2]
            q = [[round(p[0] * 1000), round(p[1] * 1000)] for p in c]; o = [k, *q[0]]; l = q[0]
            for p in q[1:]:
                if max(abs(p[0] - l[0]), abs(p[1] - l[1])) >= 4 or p is q[-1]: o += [p[0] - l[0], p[1] - l[1]]; l = p
            if len(o) > 4: out.append(o)
    return out
def strasse(p):
    if 'Ferry' in (p['type'] or ''): return None
    return 0 if p['expressway'] else 1 if p['type'] in ('Major Highway', 'Beltway') or p['scalerank'] <= 6 else 2
de = {}
for f in ne('ne_10m_populated_places'):
    p = f['properties']
    if p.get('NAME_DE'):
        for n in {p['NAME'], p['NAMEASCII'], p.get('NAME_EN')}: de.setdefault(n, []).append((*f['geometry']['coordinates'], p['NAME_DE']))
orte = []
with zipfile.ZipFile(datei('cities500.zip', 'https://download.geonames.org/export/dump/cities500.zip')) as z:
    for l in io.TextIOWrapper(z.open('cities500.txt'), encoding='utf8'):
        a = l.split('\t'); la, lo, pop = float(a[4]), float(a[5]), int(a[14])
        if not (A0 < la < A1 and O0 < lo < O1) or a[7] in ('PPLX', 'PPLH', 'PPLQ', 'PPLW') or pop < (1000 if GEBIET == 'europa' else 0): continue
        n = next((d for x, y, d in de.get(a[1], []) if abs(x - lo) < .3 and abs(y - la) < .3), a[1]); orte.append([n, round(la * 1000), round(lo * 1000), pop])
orte.sort(key=lambda o: -o[3])
if GEBIET != 'europa':       # dünn besiedelt: Orte aus Natural Earth ergänzen, die in GeoNames fehlen
    for f in ne('ne_10m_populated_places'):
        lo, la = f['geometry']['coordinates']; p = f['properties']
        if A0 < la < A1 and O0 < lo < O1 and not any(abs(o[1] / 1000 - la) + abs(o[2] / 1000 - lo) < .1 for o in orte): orte.append([p.get('NAME_DE') or p['NAME'], round(la * 1000), round(lo * 1000), int(max(p['POP_MAX'], 1))])
fl = lambda p: None if p['featurecla'] in ('Lake Centerline',) else 0 if p['scalerank'] <= 6 else 1
D = dict(orte=orte, strassen=linien(ne('ne_10m_roads'), strasse), fluesse=linien(ne('ne_10m_rivers_lake_centerlines') + ne('ne_10m_rivers_europe'), fl), seen=linien(ne('ne_10m_lakes') + ne('ne_10m_lakes_europe'), lambda p: 0),
         grenzen=linien(ne('ne_10m_admin_0_boundary_lines_land'), lambda p: 0) + linien(ne('ne_10m_admin_1_states_provinces_lines'), lambda p: 1), kueste=linien(ne('ne_10m_coastline'), lambda p: 0))
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', f'karte-{GEBIET}.json'); json.dump(D, open(p, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(GEBIET, {k: len(v) for k, v in D.items()}, os.path.getsize(p) // 1024, 'KB', [o[0] for o in orte[:12]])
