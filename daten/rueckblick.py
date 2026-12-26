"""Rechnet einen vergangenen Tag aus dem Prognosestand eines einzelnen Modelllaufs, zum Vergleich mit geflogenen Aufgaben.
Aufruf: python3 daten/rueckblick.py AUSGABE.json JJJJ-MM-TT LAT LON NAME [--lauf 0] [--box la0,la1,lo0,lo1]
Quelle: Single Runs API von Open-Meteo (CC BY 4.0, Läufe ab April 2026, frei für nicht kommerzielle Nutzung). Außerhalb der Box bleiben die Felder leer.
Die Rechnung selbst ist dieselbe wie im täglichen Betrieb (modelle.compute), nur die Quelle ist eine andere."""
import argparse, datetime as dt, json, subprocess, sys, time, urllib.parse
from zoneinfo import ZoneInfo
import numpy as np
import modelle
API = 'https://single-runs-api.open-meteo.com/v1/forecast'
NAME = {'dwd_icon_eu': 'icon_eu', 'dwd_icon_d2': 'icon_d2', 'ecmwf_ifs025': 'ecmwf_ifs025', 'ncep_gfs025': 'gfs025', 'ncep_gfs013': 'gfs013', 'meteofrance_arome_france0025': 'meteofrance_arome_france0025'}
MITTEL = {'direct_radiation', 'diffuse_radiation', 'shortwave_radiation', 'sensible_heat_flux'}
LAUF, ORTE = None, None
# Das Laufarchiv enthält weniger Druckflächen als der tägliche Betrieb, die Obergrenze der Thermik ist dadurch gröber
FLAECHEN = {'icon_eu': ([925, 850, 700, 600], [925, 850]), 'icon_d2': ([850, 700, 600], [850]), 'arome': ([925, 850, 700, 600], [925, 850]), 'gfs': ([925, 850, 700, 600], [925, 850])}

def hole(modell, var, la, lo):
    q = dict(latitude=','.join(f'{x:.4f}' for x in la), longitude=','.join(f'{x:.4f}' for x in lo), elevation=','.join(['nan'] * len(la)), hourly=','.join(var), models=modell, run=LAUF.strftime('%Y-%m-%dT%H:%M'), forecast_days=2, wind_speed_unit='ms', timezone='GMT', cell_selection='nearest')
    for k in range(5):
        r = subprocess.run(['curl', '-sS', '-m', '180', API + '?' + urllib.parse.urlencode(q, safe=',:')], capture_output=True, text=True)
        try: o = json.loads(r.stdout)
        except ValueError: o = {'error': True, 'reason': r.stderr or r.stdout[:200]}
        if isinstance(o, list) or not o.get('error'): time.sleep(3); return o if isinstance(o, list) else [o]
        print(modell, 'Versuch', k + 1, o.get('reason'), flush=True); time.sleep(65 if 'limit' in str(o.get('reason')) else 10)
    raise RuntimeError(o.get('reason'))

def load(m, names, idx, t0, t1, L, step):
    """Ersetzt modelle.load: gleiche Größen, Einheiten und Zeitraster, aber aus einem festen Lauf."""
    N = (t1 - t0) // step; out = {v: np.full((len(idx), N), np.nan) for v in names}; la, lo = ORTE; frage = set()
    for v in names:
        if v.startswith(('wind_u', 'wind_v')): e = v.split('_component_')[1]; frage |= {f'wind_speed_{e}', f'wind_direction_{e}'}
        else: frage.add(v)
    frage = sorted(frage); h0 = int(LAUF.timestamp()) // 3600
    for a in range(0, len(la), 60):
        for p, o in enumerate(hole(NAME[m], frage, la[a:a + 60], lo[a:a + 60]), a):
            H = {k: np.array([np.nan if x is None else x for x in o['hourly'].get(k, [])], float) for k in frage}; n = len(o['hourly']['time'])
            for v in names:
                if v.startswith(('wind_u', 'wind_v')):
                    e = v.split('_component_')[1]; w = np.radians(H[f'wind_direction_{e}']); x = -H[f'wind_speed_{e}'] * (np.sin(w) if v[5] == 'u' else np.cos(w))
                else: x = H[v]
                if len(x) != n: continue
                for i in range(N):
                    t = t0 + i * step - h0
                    if step > 1 and (v in MITTEL or v == 'precipitation'):   # rückwärtige Mittel und Summen über den Modellschritt
                        s = x[max(0, t - step + 1):t + 1]; s = s[np.isfinite(s)] if t >= 0 else []; out[v][p, i] = np.nan if not len(s) else s.sum() if v == 'precipitation' else s.mean()
                    elif 0 <= t < n: out[v][p, i] = x[t]
    return out

def main():
    global LAUF, ORTE
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('tag'); ap.add_argument('lat', type=float); ap.add_argument('lon', type=float); ap.add_argument('name'); ap.add_argument('--lauf', type=int, default=0); ap.add_argument('--box'); ap.add_argument('--zone', default='Europe/Berlin'); a = ap.parse_args()
    d = dt.date.fromisoformat(a.tag); LAUF = dt.datetime(d.year, d.month, d.day, a.lauf, tzinfo=dt.timezone.utc); modelle.load = load; modelle.M.update({m: modelle.M[m][:6] + f for m, f in FLAECHEN.items()})
    off = int(dt.datetime(d.year, d.month, d.day, 12, tzinfo=ZoneInfo(a.zone)).utcoffset().total_seconds() // 3600); T0 = int(LAUF.timestamp()) // 3600 - a.lauf - off   # Stunde 0 Ortszeit
    n = 21; dla, dlo = 300 / 111.2 / 10, 300 / 111.2 / 10 / np.cos(np.radians(a.lat)); las = a.lat + (np.arange(n) - 10) * dla; los = a.lon + (np.arange(n) - 10) * dlo
    gy, gx = [g.ravel() for g in np.meshgrid(las, los, indexing='ij')]; b = [float(x) for x in a.box.split(',')] if a.box else [-90, 90, -180, 180]; P = np.nonzero((gy >= b[0]) & (gy <= b[1]) & (gx >= b[2]) & (gx <= b[3]))[0]
    init = int(LAUF.timestamp()); kopf = dict(id='rueck', name=a.name, lat=a.lat, lon=a.lon, tz=a.zone, days=[a.tag], generated=int(time.time()), archive=True, lauf=a.lauf); models, fields, ratio, eigen = {}, [], {}, []
    for m in ('icon_eu', 'ecmwf', 'icon_d2', 'arome', 'gfs'):
        feld = m in ('icon_eu', 'ecmwf'); la, lo = np.r_[a.lat, gy[P]] if feld else np.array([a.lat]), np.r_[a.lon, gx[P]] if feld else np.array([a.lon]); ORTE = la, lo
        r = modelle.compute(m, list(la), list(lo), T0 + 7, T0 + 22, True, None if m.startswith('icon') else ratio['icon_eu'][:len(la)])
        if not r or not np.isfinite(r['climb'][0]).any(): print(m, 'ohne Werte'); continue
        if m == 'icon_eu': ratio[m] = np.where(np.isfinite(r['ratio']), r['ratio'], .25)
        if r['eigen']: eigen.append(m)
        z = lambda x, k: [None if not np.isfinite(v) else round(float(v), k) for v in x]
        models[m] = dict(climb=z(r['climb'][0], 1), top=[None if not np.isfinite(v) else int(round(v / 10) * 10) for v in r['top'][0]], cu=[int(v) for v in r['cu'][0]], ws=z(r['bl'][0], 0), wd=z(r['wd'][0], 0), w10=z(r['w10'][0], 0), gust=z(r['g10'][0], 0),
                         low=z(r['low'][0], 0), mid=z(r['mid'][0], 0), high=z(r['high'][0], 0), rain=z(r['rain'][0], 1), cape=z(r['cape'][0], 0), t2=z(r['t2'][0], 1), init=init, elev=round(float(r['zs'][0])))
        print(m, 'Steigen', models[m]['climb'], 'Höhe', models[m]['top'], flush=True)
        if feld:
            def voll(k):
                g = np.full((13, n * n), np.nan); g[:, P] = (r[k] if isinstance(k, str) else k)[1:, 1:14].T; return g
            zs = np.zeros(n * n); zs[P] = r['zs'][1:]
            fields.append(dict(kopf, h0=8, nh=13, model=m, init=init, n=n, lats=[round(float(x), 4) for x in las], lons=[round(float(x), 4) for x in los], zs=[int(round(x / 10) * 10) for x in zs],
                               climb=modelle.b64(voll('climb'), 20), top=modelle.b64(voll('top'), .05), u=modelle.b64(voll('u'), 1, 127), v=modelle.b64(voll('v'), 1, 127), wind={h: [modelle.b64(voll(w), 1, 127) for w in uv] for h, uv in r['wind'].items()}))
    k = dict(la0=float(las[0]), la1=float(las[-1]), lo0=float(los[0]), lo1=float(los[-1])); hi, mi, ti = modelle.terrain(k['la0'], k['la1'], k['lo0'], k['lo1'], 200, 200)
    t8 = lambda x: modelle.b64(x, null=False); json.dump(dict(point=dict(kopf, h0=7, nh=15, models=models, eigen=eigen), fields=fields, terrain=dict(n=200, **k, hi=t8(hi), mid=t8(mi), lo=t8(ti))), open(a.out, 'w'), separators=(',', ':'))
if __name__ == '__main__': main()
