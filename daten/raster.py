"""Rechnet alle Modelle auf dem gemeinsamen Raster und schreibt die Dateien für die Webseite.
Aufruf: python3 daten/raster.py AUSGABE [--date JJJJ-MM-TT --days N] [--bbox la0,la1,lo0,lo1]
  index.json            Raster, Zeiten, Modellläufe, genau gerechnete Plätze
  s/<j>_<i>.json        Streckenfeld (ICON, ECMWF), Kachel aus 12 x 12 Punkten, 5 Tage, unter wind je Höhe (10 m, sonst hPa) u und v für die Winddrehung
  p/<j>_<i>.json        Modellvergleich (alle Modelle), Kachel aus 6 x 6 Punkten plus Überlappung, 7 Tage
  o/<id>.json           Modellvergleich genau am Flugplatz (daten/plaetze.json)
Stunden sind UTC. Werte sind Bytes: climb 0,05 m/s, top 20 m (Namibia 30 m, siehe tope), Wind und Böen 1 km/h, rain 0,1 mm, cape 20 J/kg, Wolken low/mid/high 1 %, cu 1 = Cumulus möglich, hf 4 W/m² (Wärmestrom vom Boden, nur fürs Flugbuch, bei Modellen außerhalb von eigen aus ICON übertragen), 255 = fehlt."""
import argparse, datetime as dt, json, os, sys, time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import multiprocessing as mp
import numpy as np
from gebiet import *
import modelle

HIER = os.path.dirname(os.path.abspath(__file__))
H0, NH, TAGE, FTAGE = 4, 18, 7, 5       # 4 bis 21 Uhr UTC
SKALA = dict(climb=20, top=1 / G['tope'], ws=1, gust=1, rain=10, cape=.05, low=1, mid=1, high=1, cu=1, hf=.25)
QUELLE = dict(climb='climb', top='top', ws='bl', gust='g10', rain='rain', cape='cape', low='low', mid='mid', high='high', cu='cu', hf='hfx')

def rechne(a):
    mid, la, lo, t0, t1, archiv, ratio = a
    t = time.time(); r = modelle.compute(mid, la, lo, t0, t1, archiv, ratio)
    print(mid, 'fertig' if r else 'nicht verfügbar', round(time.time() - t), 's', flush=True)
    return r and {k: r[k] for k in ('climb', 'top', 'u', 'v', 'wind', 'bl', 'g10', 'rain', 'cape', 'low', 'mid', 'high', 'cu', 'hfx', 'zs', 'ratio', 'init', 'eigen')}

def sicher(a, versuche=3):
    """Jedes Modell in einem eigenen Prozess: Die Lesebibliothek ist im Test einmal abgestürzt, das darf nur diesen Versuch kosten."""
    for k in range(versuche):
        try:
            with ProcessPoolExecutor(1, mp_context=mp.get_context('spawn')) as ex: return ex.submit(rechne, a).result()
        except Exception as e: print(a[0], 'Versuch', k + 1, 'gescheitert:', repr(e), flush=True)
    return None

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--date'); ap.add_argument('--days', type=int, default=TAGE); ap.add_argument('--bbox'); a = ap.parse_args()
    d0 = dt.date.fromisoformat(a.date) if a.date else dt.datetime.now(dt.timezone.utc).date()
    T0 = int(dt.datetime(d0.year, d0.month, d0.day, tzinfo=dt.timezone.utc).timestamp()) // 3600
    nd, fd = a.days, min(a.days, FTAGE); tage = [(d0 + dt.timedelta(i)).isoformat() for i in range(nd)]
    rows = np.array([24 * d + H0 + h for d in range(nd) for h in range(NH)]); T1 = T0 + int(rows[-1]) + 1

    land = np.array([[c == '#' for c in z] for z in open(f"{HIER}/{G['land']}").read().split()]) if G['land'] else np.ones((NLA, NLO), bool)
    gy, gx = np.meshgrid(lats, lons, indexing='ij')
    if a.bbox:
        b = [float(x) for x in a.bbox.split(',')]; land &= (gy >= b[0]) & (gy <= b[1]) & (gx >= b[2]) & (gx <= b[3])
    orte = json.load(open(f"{HIER}/{G['orte']}"))
    if a.bbox: orte = [o for o in orte if b[0] <= o['lat'] <= b[1] and b[2] <= o['lon'] <= b[3]]
    P = np.nonzero(land.ravel())[0]
    la = np.r_[gy.ravel()[P], [o['lat'] for o in orte]]; lo = np.r_[gx.ravel()[P], [o['lon'] for o in orte]]
    print(len(P), 'Rasterpunkte,', len(orte), 'Plätze', flush=True)

    # ICON zuerst: sein Verhältnis von Wärmestrom zu Strahlung wird auf Modelle ohne eigenen Wärmestrom übertragen
    res = {}
    with ThreadPoolExecutor(3) as ex:
        def stufe(mids, ratio): res.update({m: r for m, r in zip(mids, ex.map(sicher, [(m, la, lo, T0, T1, bool(a.date), ratio) for m in mids])) if r})
        stufe(G['icon'], None)
        ratio = np.full((len(la), T1 - T0), np.nan)
        for m in ('icon_eu', 'icon'):
            if m in res: ratio = np.where(np.isfinite(ratio), ratio, res[m]['ratio'])
        stufe(G['rest'], np.where(np.isfinite(ratio), ratio, .25))

    anteil = {m: float(np.isfinite(r['climb'][:, rows[:fd * NH]]).mean()) for m, r in res.items()}
    print('Anteil gültiger Werte, Tage 1 bis 5:', {m: round(x, 2) for m, x in anteil.items()}, flush=True)
    icon = next((m for m in ('icon_eu', 'icon') if anteil.get(m, 0) > .7), None)
    if not icon or anteil.get('ecmwf', 0) < .7: sys.exit('ICON oder ECMWF unvollständig, alte Daten bleiben stehen')
    res = {m: r for m, r in res.items() if anteil[m] > .02}

    n = len(P); os.makedirs(a.out, exist_ok=True)
    for s in 'spo': os.makedirs(f'{a.out}/{s}', exist_ok=True)
    def voll(x, leer, tt):     # [Punkt, Zeit] -> [Zeit, ny, nx], offenes Meer bekommt einen Leerwert
        g = np.full((len(tt), NLA * NLO), float(leer)); g[:, P] = x[:n, tt].T; return g.reshape(len(tt), NLA, NLO)
    dump = lambda o, f: json.dump(o, open(f'{a.out}/{f}.json', 'w'), separators=(',', ':'))
    hoehe = lambda r: [round(float(z)) for z in np.nan_to_num(r['zs'])]

    F = {}
    for m in (icon, 'ecmwf'):
        r, tt = res[m], rows[:fd * NH]; ok = np.isfinite(r['climb']) & np.isfinite(r['top'])
        q = {k: np.where(ok, r[k], np.nan) for k in ('climb', 'top', 'u', 'v')}
        zs = np.zeros(NLA * NLO); zs[P] = np.nan_to_num(r['zs'][:n]); F[m] = {k: voll(q[k], 0, tt) for k in q}; F[m]['zs'] = zs.reshape(NLA, NLO); F[m]['wind'] = {h: [voll(np.where(ok, w, np.nan), 0, tt) for w in uv] for h, uv in r['wind'].items()}
    for j in range(0, NLA, KACHEL):
        for i in range(0, NLO, KACHEL):
            s = np.s_[j:j + KACHEL, i:i + KACHEL]
            if not land[s].any(): continue
            dump({m: dict(zs=[int(round(z / 10)) * 10 for z in f['zs'][s].ravel()], climb=modelle.b64(f['climb'][:, *s], 20), top=modelle.b64(f['top'][:, *s], SKALA['top']),
                          u=modelle.b64(f['u'][:, *s], 1, 127), v=modelle.b64(f['v'][:, *s], 1, 127),
                          wind={h: [modelle.b64(w[:, *s], 1, 127) for w in uv] for h, uv in f['wind'].items()}) for m, f in F.items()}, f's/{j // KACHEL}_{i // KACHEL}')

    V = {m: {k: voll(r[QUELLE[k]], np.nan, rows) for k in SKALA} for m, r in res.items()}
    Z = {m: voll(np.repeat(r['zs'][:, None], 1, 1), np.nan, [0])[0] for m, r in res.items()}
    for j in range(0, NLA, KP):
        for i in range(0, NLO, KP):
            s = np.s_[j:j + KP + 1, i:i + KP + 1]
            if land[s].any(): dump({m: dict(zs=[None if not np.isfinite(z) else round(float(z)) for z in Z[m][s].ravel()], **{k: modelle.b64(v[k][:, *s], SKALA[k]) for k in SKALA})
                                    for m, v in V.items() if np.isfinite(v['climb'][:, *s]).any()}, f'p/{j // KP}_{i // KP}')
    for c, o in enumerate(orte):
        dump({m: dict(zs=hoehe(r)[n + c], **{k: modelle.b64(r[QUELLE[k]][n + c, rows], SKALA[k]) for k in SKALA}) for m, r in res.items() if np.isfinite(r['climb'][n + c, rows]).any()}, 'o/' + o['id'])

    from timezonefinder import TimezoneFinder
    tf = TimezoneFinder(); zonen, zi = [], np.full(NLA * NLO, -1)
    for p in P:
        z = tf.timezone_at(lat=float(gy.ravel()[p]), lng=float(gx.ravel()[p])) or 'Europe/Berlin'
        if z.startswith('Etc/'): continue
        if z not in zonen: zonen.append(z)
        zi[p] = zonen.index(z)
    dump(dict(v=1, gebiet=GEBIET, tope=G['tope'], generated=int(time.time()), archiv=bool(a.date), days=tage, fd=fd, h0=H0, nh=NH, la0=LA0, dla=DLA, nla=NLA, lo0=LO0, dlo=DLO, nlo=NLO, kachel=KACHEL, kp=KP, fein=FEIN,
              felder=list(F), eigen=[m for m, r in res.items() if r['eigen']], init={m: r['init'] for m, r in res.items()}, zonen=zonen, zi=zi.tolist(), orte=orte), 'index')
if __name__ == '__main__': main()
