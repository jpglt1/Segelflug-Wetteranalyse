"""Liest Wettermodelle (Open-Meteo Open Data auf AWS S3, CC BY 4.0) und rechnet daraus Thermikgrößen.
Methode: Paket-Aufstieg (T2m + 0,5 K, trockenadiabatisch) bis zur Umgebungstemperatur, Kondensationsniveau aus T/Td,
w* aus Bodenwärmestrom und Höhe, erwartetes Steigen = w* - 0,5 m/s, Abschläge für Regen und Wind > 30 km/h."""
import asyncio, sys, os, json, math, re
import numpy as np, fsspec
from omfiles import OmFileReader, OmFileReaderAsync
LOOP = asyncio.new_event_loop(); asyncio.set_event_loop(LOOP)
S3 = dict(anon=True, client_kwargs={'region_name': 'us-west-2'}, config_kwargs={'max_pool_connections': 100})
FS = fsspec.filesystem('s3', **S3); AFS = fsspec.filesystem('s3', asynchronous=True, **S3); SEM = asyncio.Semaphore(100)
CACHE = os.path.expanduser('~/.cache/segelwetter'); os.makedirs(CACHE, exist_ok=True)
SINK = 0.5   # an Flachlandflügen der 18-m-Klasse angepasst und an weiteren geprüft
# id: (live-Pfad, Archiv-Pfad, Oberflächen-Pfad oder None, Chunk, Schritt h, Horizont h, Druckflächen, Windflächen)
M = {
 'icon_d2': ('dwd_icon_d2_native', 'dwd_icon_d2', None, 121, 1, 48, [975, 950, 850, 700, 600], [950, 850]),
 'arome':   ('meteofrance_arome_france0025',)*2 + (None, 108, 1, 51, [950, 925, 900, 850, 800, 750, 700, 600], [925, 850]),
 'icon_eu': ('dwd_icon_eu_native', 'dwd_icon_eu', None, 193, 1, 120, [950, 925, 900, 850, 800, 700, 600], [925, 850]),
 'icon':    ('dwd_icon_global_native', None, None, 253, 1, 180, [950, 925, 900, 850, 800, 700, 600], [925, 850]),
 'ecmwf':   ('ecmwf_ifs025',)*2 + (None, 104, 3, 240, [1000, 925, 850, 700, 600], [925, 850]),
 'gfs':     ('ncep_gfs025',)*2 + ('ncep_gfs013', 481, 1, 240, [950, 925, 900, 850, 800, 750, 700, 600], [925, 850]),
}
# Hochland mit sehr hoher Thermik: Druckflächen bis 400 hPa (rund 7.500 m) und Wind in der dortigen Arbeitshöhe, denn 925 hPa liegt unter dem Boden
HOCH = {'icon': ([900, 850, 800, 700, 600, 500, 400], [800, 700, 600]), 'ecmwf': ([850, 700, 600, 500, 400], [850, 700, 600]), 'gfs': ([900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400], [800, 700, 600])}
if os.environ.get('SEGEL_GEBIET') == 'namibia': M.update({m: M[m][:6] + HOCH[m] for m in HOCH})
_R, _G, _META = {}, {}, {}
def opn(p):
    if p not in _R:
        try: _R[p] = OmFileReader.from_fsspec(FS, 'openmeteo/data/' + p)
        except FileNotFoundError: _R[p] = None
    return _R[p]
def meta(m):
    if m not in _META:
        _META[m] = json.loads(FS.cat('openmeteo/data/%s/static/meta.json' % m))
    return _META[m]
def grid_index(m, lats, lons):
    """Liste von Indextupeln je Punkt, None außerhalb des Modellgebiets."""
    if m.endswith('_native'):
        if m not in _G:
            f = f'{CACHE}/{m}.npz'
            if not os.path.exists(f):
                FS.get(f'openmeteo/data/{m}/static/coordinates.om', f + '.om'); r = OmFileReader.from_path(f + '.om')
                a = {k: r.get_child_by_name(k).read_array((0, slice(None))) for k in ('lat', 'lon')}
                np.savez(f, **a)
            z = np.load(f); _G[m] = (z['lat'], z['lon'])
        la, lo = _G[m]; out = []
        near = np.nonzero((la > min(lats) - .3) & (la < max(lats) + .3) & (lo > min(lons) - .5) & (lo < max(lons) + .5))[0]
        if not len(near): return [None] * len(lats)
        la, lo = la[near], lo[near]
        for y, x in zip(lats, lons):
            d = (la - y)**2 + ((lo - x) * math.cos(math.radians(y)))**2
            i = int(np.argmin(d)); out.append((0, int(near[i])) if d[i] < .15**2 else None)
        return out
    b = [float(v) for v in re.search(r'BBOX\[([^\]]+)\]', meta(m)['crs_wkt']).group(1).split(',')]
    r = opn(f'{m}/static/HSURF.om'); ny, nx = r.shape[:2]
    out = []
    for y, x in zip(lats, lons):
        j = round((y - b[0]) / (b[2] - b[0]) * (ny - 1)); i = round((x - b[1]) / (b[3] - b[1]) * (nx - 1))
        if b[3] - b[1] > 359: i %= nx
        out.append((j, i) if 0 <= j < ny and 0 <= i < nx else None)
    return out
_A = {}
def gather(cs):
    async def g(): return await asyncio.gather(*cs)
    return LOOP.run_until_complete(g())
async def aopen(p):
    if p in _A: return
    for k in range(3):
        try:
            async with SEM: _A[p] = await asyncio.wait_for(OmFileReaderAsync.from_fsspec(AFS, 'openmeteo/data/' + p), 25)
            return
        except FileNotFoundError: _A[p] = None; return
        except Exception as e:
            if k == 2: print('Öffnen fehlgeschlagen', p, repr(e), file=sys.stderr); _A[p] = None
def read_many(jobs):
    async def one(j):
        r, key = j
        if r is None: return None
        for k in range(3):
            try:
                async with SEM: return np.asarray(await asyncio.wait_for(r.read_array(key), 25), float)
            except Exception as e:
                if k == 2: print('Lesefehler', repr(e), file=sys.stderr); return None
    return gather([one(j) for j in jobs])
def load(m, names, idx, t0, t1, L, step):
    """names -> Array [Punkt, Zeit] auf dem Modellraster t0..t1 (Stunden seit 1970, durch step teilbar)."""
    s0, s1 = t0 // step, t1 // step; n = s1 - s0
    out = {v: np.full((len(idx), n), np.nan) for v in names}; jobs, dest = [], []
    chunks = range(s0 // L, (s1 - 1) // L + 1)
    gather([aopen(f'{m}/{v}/chunk_{c}.om') for v in names for c in chunks])
    gather([aopen(f'{m}/static/HSURF.om')]); nx = _A[f'{m}/static/HSURF.om'].shape[1]
    for v in names:
        for c in chunks:
            r = _A.get(f'{m}/{v}/chunk_{c}.om')
            if r is None: continue
            a, b = max(s0, c * L), min(s1, (c + 1) * L); flat = len(r.shape) == 2   # ältere Archivdateien sind flach abgelegt
            w = r.chunks[-2]; blocks = {}
            for p, ix in enumerate(idx):    # Punkte im selben Dateiblock mit einem Abruf lesen
                if ix is None: continue
                row, col = (0, ix[0] * nx + ix[1]) if flat else ix
                blocks.setdefault((row, col // w), []).append((p, col))
            for (row, _), pc in blocks.items():
                lo, hi = min(q for _, q in pc), max(q for _, q in pc) + 1
                t = slice(a - c * L, b - c * L); jobs.append((r, (slice(lo, hi), t) if flat else (row, slice(lo, hi), t)))
                dest.append((v, [p for p, _ in pc], [q - lo for _, q in pc], a - s0, b - s0))
    for (v, p, q, a, b), x in zip(dest, read_many(jobs)):
        if x is not None: out[v][p, a:b] = x.reshape(-1, b - a)[q]
    return out
def surface_height(m, idx):
    f = f'{m}/static/HSURF.om'; gather([aopen(f)]); r = _A[f]
    x = read_many([(r if i else None, i) for i in idx])
    return np.array([np.nan if a is None else max(float(a), 0) for a in x])
def dewpoint(t, rh):
    g = np.log(np.clip(rh, 1, 100) / 100) + 17.625 * t / (243.04 + t)
    return 243.04 * g / (17.625 - g)
def thermals(d, zs, levels, hflux):
    t2 = d['temperature_2m']; P, N = t2.shape
    Z = np.stack([d[f'geopotential_height_{l}hPa'] for l in levels]); T = np.stack([d[f'temperature_{l}hPa'] for l in levels])
    top = np.full((P, N), np.nan)
    for p in range(P):
        for n in range(N):
            z, t = Z[:, p, n], T[:, p, n]
            if not np.isfinite(t2[p, n] + z.sum() + t.sum()): continue
            k = z > zs[p] + 60
            zz = np.r_[zs[p] + 2, z[k]]; tt = np.r_[t2[p, n], t[k]]
            ex = t2[p, n] + .5 - .0098 * (zz - zs[p] - 2) - tt      # Auftrieb des Pakets
            neg = np.nonzero(ex <= 0)[0]
            if len(neg): i = neg[0]; h = zz[i-1] + (zz[i] - zz[i-1]) * ex[i-1] / (ex[i-1] - ex[i])
            else: h = zz[-1]
            top[p, n] = h
    lcl = zs[:, None] + 125 * np.maximum(t2 - dewpoint(t2, d['relative_humidity_2m']), 0)
    cu = lcl < top
    use = np.minimum(top, lcl); zi = np.maximum(use - zs[:, None], 0)
    wstar = np.cbrt(9.81 / (t2 + 273.15) * zi * np.maximum(hflux, 0) / 1200)
    return use, cu, zi, wstar
def compute(mid, lats, lons, t0, t1, archive, ratio=None):
    live, arch, sfc, L, step, hor, lev, wl = M[mid]
    m = arch if archive else live
    if m is None: return None
    idx = grid_index(m, lats, lons)
    if all(i is None for i in idx): return None
    is_icon = mid.startswith('icon')
    rad = ['direct_radiation', 'diffuse_radiation'] if is_icon else ['shortwave_radiation']
    lv = [f'{v}_{l}hPa' for l in lev for v in ('temperature', 'geopotential_height')]
    wv = [f'wind_{c}_component_{l}hPa' for l in wl for c in 'uv']
    s_names = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_u_component_10m', 'wind_v_component_10m', 'wind_gusts_10m'] + rad + (['sensible_heat_flux'] if is_icon or mid == 'gfs' else [])
    a0, a1 = (t0 // step - 1) * step, (t1 // step + 2) * step
    d = load(m, lv + wv + ['cape'], idx, a0, a1, L, step)
    sm = sfc or m; sidx = grid_index(sm, lats, lons) if sfc else idx
    d.update(load(sm, s_names, sidx, a0, a1, L, step))
    if sfc and np.isnan(d['wind_gusts_10m']).all(): d.update(load(m, ['wind_gusts_10m'], idx, a0, a1, L, step))
    if mid == 'arome' and not archive:      # Open-Meteo führt den AROME-Wärmestrom nicht, alte Läufe gibt es nirgends frei
        try:
            import arome; d['sensible_heat_flux'] = arome.waermestrom(lats, lons, a0, a1)
        except Exception as e: print('AROME-Wärmestrom fehlt, es gilt das Verhältnis aus ICON:', repr(e), file=sys.stderr, flush=True)
    zs = surface_height(sm, sidx)
    grid = np.arange(a0, a1, step, float); hrs = np.arange(t0, t1, dtype=float)
    def ip(x, shift=0.):    # rückwärtige Mittel gelten für die Intervallmitte
        o = np.empty((x.shape[0], len(hrs)))
        for p in range(x.shape[0]):
            i = np.clip(np.floor((hrs - grid[0] + shift) / step).astype(int), 0, len(grid) - 2)
            f = (hrs + shift - grid[0]) / step - i
            o[p] = np.where(f < 1e-9, x[p, i], x[p, i] * (1 - f) + x[p, i+1] * f)
        return o
    acc = set(rad) | {'sensible_heat_flux', 'precipitation'}
    d = {k: ip(v, step / 2 if k in acc else 0) for k, v in d.items()}
    d['precipitation'] = d['precipitation'] / step
    sw = sum(d[r] for r in rad)
    if is_icon:
        h = -d['sensible_heat_flux']
        own = np.clip(np.where(sw > 50, h / np.maximum(sw, 1), 0), 0, .6)
    else:
        h = sw * (ratio if ratio is not None else .25)
        if 'sensible_heat_flux' in d: h = np.where(np.isfinite(d['sensible_heat_flux']), d['sensible_heat_flux'], h)     # GFS und AROME: eigener Wert, nach oben positiv
    use, cu, zi, ws = thermals(d, zs, lev, h)
    u = np.mean([d[f'wind_u_component_{l}hPa'] for l in wl], 0) * 3.6; v = np.mean([d[f'wind_v_component_{l}hPa'] for l in wl], 0) * 3.6
    wind = {str(h): (d[f'wind_u_component_{e}'] * 3.6, d[f'wind_v_component_{e}'] * 3.6) for h, e in [(10, '10m')] + [(l, f'{l}hPa') for l in wl]}  # einzeln für die Drehung mit der Höhe
    bl = np.hypot(u, v); rain = d['precipitation']
    f = np.clip(1 - (bl - 30) / 40, .3, 1) * np.where(rain >= .5, 0, np.where(rain >= .1, .5, 1))
    climb = np.maximum(ws * f - SINK, 0); climb = np.where(np.isfinite(ws + f), climb, np.nan)
    init = None if archive else meta(m)['last_run_initialisation_time']
    if init:
        bad = hrs > init / 3600 + hor
        for x in (climb, use): x[:, bad] = np.nan
    zs = np.where(np.isfinite(zs), zs, 0)
    return dict(wstar=ws, zs=zs, climb=climb, top=use, cu=cu, u=u, v=v, bl=bl, wind=wind, wd=(np.degrees(np.arctan2(-u, -v)) % 360), g10=d['wind_gusts_10m'] * 3.6,
                w10=np.hypot(d['wind_u_component_10m'], d['wind_v_component_10m']) * 3.6, low=d['cloud_cover_low'], mid=d['cloud_cover_mid'], high=d['cloud_cover_high'], rain=rain, cape=d['cape'], t2=d['temperature_2m'],
                ratio=own if is_icon else None, init=init, hfx=h, eigen=is_icon or ('sensible_heat_flux' in d and float(np.isfinite(d['sensible_heat_flux']).mean()) > .3))
def b64(a, scale=1, off=0, null=True):
    import base64
    x = np.ravel(np.asarray(a, float)) * scale + off
    y = np.clip(np.round(x), 0, 254 if null else 255); y[~np.isfinite(x)] = 255 if null else 0
    return base64.b64encode(y.astype(np.uint8).tobytes()).decode()
def terrain(la0, la1, lo0, lo1, ny, nx):
    """Höchster, mittlerer und tiefster Punkt je Zelle aus den Terrain Tiles (AWS Open Data) in Einheiten von 20 m."""
    from PIL import Image; import io
    Z = 8; N = 2**Z * 256
    px = lambda o: (o + 180) / 360 * N
    py = lambda a: (1 - math.asinh(math.tan(math.radians(a))) / math.pi) / 2 * N
    X0, X1, Y0, Y1 = int(px(lo0)), int(px(lo1)), int(py(la1)), int(py(la0))
    T = fsspec.filesystem('s3', anon=True, client_kwargs={'region_name': 'us-east-1'})
    keys = [f'elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png' for x in range(X0 // 256, X1 // 256 + 1) for y in range(Y0 // 256, Y1 // 256 + 1)]
    raw = T.cat(keys)
    hi = np.full((ny, nx), -1.); lo = np.full((ny, nx), 1e5); su = np.zeros((ny, nx)); ct = np.zeros((ny, nx))
    for k, v in raw.items():
        x, y = [int(q) for q in k.replace('.png', '').split('/')[-2:]]
        a = np.asarray(Image.open(io.BytesIO(v)).convert('RGB'), float); h = np.maximum(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768, 0)
        lons = (x * 256 + np.arange(256) + .5) / N * 360 - 180
        lats = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y * 256 + np.arange(256) + .5) / N))))
        i = np.floor((lons - lo0) / (lo1 - lo0) * nx).astype(int); j = np.floor((lats - la0) / (la1 - la0) * ny).astype(int)
        J, I = np.meshgrid(j, i, indexing='ij'); m = (J >= 0) & (J < ny) & (I >= 0) & (I < nx)
        np.maximum.at(hi, (J[m], I[m]), h[m]); np.minimum.at(lo, (J[m], I[m]), h[m]); np.add.at(su, (J[m], I[m]), h[m]); np.add.at(ct, (J[m], I[m]), 1)
    if (ct == 0).any(): raise RuntimeError('Geländekacheln unvollständig')
    return np.ceil(hi / 20), su / ct / 20, lo / 20
