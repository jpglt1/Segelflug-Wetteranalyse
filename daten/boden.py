"""Bodenfeuchte des DWD für einen Tag als kleines Gitter, nur Deutschland.
Aufruf: .venv/bin/python daten/boden.py ZIEL.json [JJJJ-MM-TT]   ohne Datum der letzte vorhandene Tag

Quelle: DWD Climate Data Center, daily soil moisture, Reihe composite (gemischte Landnutzung), 0 bis 60 cm, in Prozent der nutzbaren Feldkapazität, 1 km, CC BY 4.0.
Die Jahresdatei fasst je 120 Tage zusammen. Geladen werden nur diese Blöcke, zusammen rund 50 MB."""
import base64, datetime, json, os, subprocess, sys, zlib
os.environ.setdefault('SSL_CERT_FILE', '/etc/ssl/cert.pem')  # das Python von python.org bringt auf dem Mac keine Wurzelzertifikate mit
import fsspec, h5py
import numpy as np
U = 'https://opendata.dwd.de/climate_environment/CDC/grids_germany/daily/soil_moisture/composite/{0}/grids_germany_daily_soil_moisture_composite_{0}_0-60_v1.nc'
LA0, DLA, NLA, LO0, DLO, NLO = 47.2, .05, 160, 5.8, .08, 117


def block(url, von, n):
    r = subprocess.run(['curl', '-sf', '--retry', '3', '-m', '300', '-r', f'{von}-{von + n - 1}', url], capture_output=True)
    print(f'  {n / 1e6:.1f} MB geladen', file=sys.stderr, flush=True)
    if r.returncode or len(r.stdout) != n: raise OSError(f'DWD liefert den Ausschnitt nicht ({r.returncode}, {len(r.stdout)} von {n} Byte)')
    return r.stdout


def gitter(tage, jahr):
    """{Datum: Feld NLA x NLO}, NaN ohne Daten. tage=None nimmt den letzten Tag der Datei."""
    url = U.format(jahr); f = fsspec.filesystem('http').open(url, block_size=2 ** 16, cache_type='blockcache', cache_options={'maxblocks': 256}); h = h5py.File(f, 'r'); v = h['paws']
    nt, ny, nx = v.shape; ct, cy, cx = v.chunks; lat, lon = h['lat'][:], h['lon'][:]; fill = int(v.attrs['_FillValue'][0]); sc = float(v.attrs['scale_factor'][0]); erster = datetime.date(jahr, 1, 1)
    tage = tage or [erster + datetime.timedelta(nt - 1)]; I = {t: (t - erster).days for t in tage}
    if any(not 0 <= i < nt for i in I.values()): raise ValueError(f'Der DWD hat {jahr} erst Werte bis {erster + datetime.timedelta(nt - 1)}')
    A = {t: np.full((ny, nx), np.nan, 'f4') for t in tage}; pl = v.id.get_create_plist(); filt = [pl.get_filter(i)[0] for i in range(pl.get_nfilters())]
    for b in sorted({i // ct for i in I.values()}):
        for y in range(0, ny, cy):
            for x in range(0, nx, cx):
                q = v.id.get_chunk_info_by_coord((b * ct, y, x)); roh = block(url, q.byte_offset, q.size)
                for k in reversed(filt):
                    if k == 1: roh = zlib.decompress(roh)
                    elif k == 2: roh = np.frombuffer(roh, 'u1').reshape(2, -1).T.tobytes()
                    elif k != 3: raise ValueError(f'unbekannter Filter {k}')
                c = np.frombuffer(roh, v.dtype).reshape(ct, cy, cx)
                for t, i in I.items():
                    if i // ct == b: s = c[i % ct][:ny - y, :nx - x]; A[t][y:y + cy, x:x + cx] = np.where(s == fill, np.nan, s * sc)
    j, i = np.floor((lat - LA0) / DLA).astype(int), np.floor((lon - LO0) / DLO).astype(int); drin = (j >= 0) & (j < NLA) & (i >= 0) & (i < NLO); o = {}
    for t, a in A.items():
        ok = drin & np.isfinite(a); k = j[ok] * NLO + i[ok]; n = np.bincount(k, minlength=NLA * NLO); s = np.bincount(k, a[ok], NLA * NLO); o[t] = np.where(n >= 8, s / np.maximum(n, 1), np.nan).reshape(NLA, NLO)
    return o


def schreibe(ziel, tag, a):
    b = np.where(np.isfinite(a), np.clip(np.nan_to_num(a), 0, 250), 255).round().astype('u1')
    json.dump({'tag': str(tag), 'gitter': [LA0, DLA, NLA, LO0, DLO, NLO], 'nfk': base64.b64encode(b.tobytes()).decode(), 'quelle': 'Deutscher Wetterdienst, Bodenfeuchte 0 bis 60 cm, auf rund 5 km gemittelt'}, open(ziel, 'w'))


if __name__ == '__main__':
    tag = datetime.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else None; jahr = (tag or datetime.date.today()).year
    try: o = gitter(tag and [tag], jahr)
    except FileNotFoundError:
        if tag: raise
        o = gitter(None, jahr - 1)  # Anfang Januar fehlt die neue Jahresdatei noch
    for t, a in o.items(): schreibe(sys.argv[1], t, a); print(t, 'Mittel', round(float(np.nanmean(a))), '% nFK')
