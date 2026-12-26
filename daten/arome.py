"""Fühlbarer Wärmestrom aus AROME (0,025°), direkt von Météo-France über data.gouv.fr, Licence Ouverte 2.0.
Open-Meteo führt diese Größe für AROME nicht. Gelesen werden nur die nötigen Abschnitte der Paketdateien SP3, rund 1 MB je Stunde."""
import datetime as dt, json, re, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
LISTE = 'https://www.data.gouv.fr/api/1/datasets/paquets-arome-resolution-0-025deg/'
LA1, LO0, D, NJ, NI = 55.4, -12.0, .025, 717, 1121

def hole(url, a=None, b=None):
    for k in range(3):
        r = subprocess.run(['curl', '-sfL', '-m', '40'] + (['-r', f'{a}-{b}'] if b else []) + [url], capture_output=True)
        if not r.returncode: return r.stdout
    raise OSError(f'nicht erreichbar: {url[-60:]}')
def kopf(h):
    """Länge der GRIB2-Nachricht und (Kategorie, Nummer) der Größe."""
    if h[:4] != b'GRIB': return None
    n = struct.unpack('>Q', h[8:16])[0]; q = 16
    while q + 11 < len(h):
        if h[q + 4] == 4: return n, (h[q + 9], h[q + 10])
        q += struct.unpack('>I', h[q:q + 4])[0]
    return n, None
def paket(url, j, i):
    """Aufsummierter Wärmestrom in J/m² an den Punkten: {Stunden seit Laufbeginn: Werte}"""
    import eccodes as ec
    o, a = 0, None
    while (k := kopf(hole(url, o, o + 399))):
        if k[1] == (0, 11): a = o if a is None else a
        elif a is not None: break
        o += k[0]
    if a is None: return {}
    b, out, p = hole(url, a, o - 1), {}, 0
    while p < len(b):
        n = kopf(b[p:p + 400])[0]; h = ec.codes_new_from_message(b[p:p + n]); p += n
        try:
            soll = dict(Ni=NI, Nj=NJ, latitudeOfFirstGridPointInDegrees=LA1, longitudeOfFirstGridPointInDegrees=LO0 % 360, jScansPositively=0, shortName='sshf', units='J m**-2')
            if any(ec.codes_get(h, k) != v for k, v in soll.items()): raise ValueError('AROME-Datei hat ein anderes Format als erwartet')
            s0, s1 = [int(x) for x in ec.codes_get(h, 'stepRange').split('-')]
            if s0: raise ValueError('AROME-Wärmestrom ist nicht mehr ab Laufbeginn aufsummiert')
            out[s1] = ec.codes_get_values(h).reshape(NJ, NI)[j, i]
        finally: ec.codes_release(h)
    return out
def waermestrom(lats, lons, t0, t1):
    """Mittel der jeweils vorangegangenen Stunde in W/m², nach oben positiv: Array [Punkt, Stunde t0..t1], fehlend = NaN."""
    lats, lons = np.asarray(lats, float), np.asarray(lons, float)
    j, i = np.round((LA1 - lats) / D).astype(int), np.round((lons - LO0) / D).astype(int); ok = (j >= 0) & (j < NJ) & (i >= 0) & (i < NI)
    out = np.full((len(lats), t1 - t0), np.nan)
    F, laeufe = {}, set()      # Während ein neuer Lauf erscheint, nennt die Liste je Zeitabschnitt verschiedene Läufe. Die Adressen unterscheiden sich nur im Laufdatum.
    for r in json.loads(hole(LISTE))['resources']:
        m = re.fullmatch(r'arome__0025__SP3__(\d+)H(\d+)H__(\d{4}-\d\d-\d\dT\d\d:00:00Z)\.grib2', r['title'])
        if m: F[int(m[1]), int(m[2])] = r['url'].replace(m[3], '{lauf}'); laeufe.add(m[3])
    if len(F) < 9: raise ValueError('AROME-Liste unvollständig')
    da = lambda u: not subprocess.run(['curl', '-sfIL', '-m', '20', '-o', '/dev/null', u]).returncode
    with ThreadPoolExecutor(5) as ex: lauf = next((l for l in sorted(laeufe, reverse=True) if all(ex.map(da, [u.replace('{lauf}', l) for u in F.values()]))), None)
    if not lauf: raise ValueError('kein vollständiger AROME-Lauf')
    start = int(dt.datetime.fromisoformat(lauf.replace('Z', '+00:00')).timestamp()) // 3600
    U = [u.replace('{lauf}', lauf) for (a, b), u in sorted(F.items()) if start + b >= t0 and start + a <= t1]
    S = {0: np.zeros(ok.sum())}
    with ThreadPoolExecutor(5) as ex:
        for x in ex.map(lambda u: paket(u, j[ok], i[ok]), U): S.update(x)
    for s in S:
        if s - 1 in S and t0 <= start + s < t1: out[ok, start + s - t0] = -(S[s] - S[s - 1]) / 3600      # im Paket zählt abwärts positiv
    print('AROME-Wärmestrom aus dem Lauf', lauf, len(S) - 1, 'Stunden', file=sys.stderr, flush=True)
    return out
