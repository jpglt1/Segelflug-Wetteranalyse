"""Waldanteil und Anteil von Wasser und Feuchtgebieten je Zelle (rund 5 km) für Mitteleuropa. Einmal rechnen, die Datei ändert sich nicht.
Aufruf: .venv/bin/python daten/bewuchs.py web/bewuchs.json

Quelle: ESA WorldCover 10 m 2021 v200, CC BY 4.0. Gelesen wird die Übersichtsstufe mit rund 300 m, also etwa 300 Stichproben je Zelle."""
import base64, json, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import fsspec
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
LA0, DLA, NLA, LO0, DLO, NLO = 45.0, .05, 240, 0.0, .08, 262
N = 1125


def kachel(q):
    la, lo = q; F = fsspec.filesystem('s3', anon=True, client_kwargs={'region_name': 'eu-central-1'}); p = f'esa-worldcover/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02d}E{lo:03d}_Map.tif'
    if not F.exists(p): return la, lo, None  # nur Meer
    im = Image.open(F.open(p, block_size=2 ** 18)); im.seek(5); g = im.tag_v2; T = g[322]; assert im.size == (N, N) and g[259] == 8 and g.get(317, 1) == 1 and T == g[323]
    a = np.zeros((N, N), 'u1'); b = -(-N // T)  # Blöcke selbst entpacken, Pillow würde dafür die ganze Kachel laden
    for i, (o, n) in enumerate(zip(g[324], g[325])): y, x = i // b * T, i % b * T; q = np.frombuffer(zlib.decompress(F.cat_file(p, start=o, end=o + n)), 'u1').reshape(T, T); a[y:y + T, x:x + T] = q[:N - y, :N - x]
    return la, lo, a


if __name__ == '__main__':
    n, w, f = (np.zeros(NLA * NLO) for _ in range(3))
    with ThreadPoolExecutor(6) as X:
        for la, lo, a in X.map(kachel, [(la, lo) for la in range(45, 57, 3) for lo in range(0, 21, 3)]):
            if a is None: print('ohne Land', la, lo); continue
            m = (np.arange(N) + .5) * 3 / N; j, i = np.floor((la + 3 - m - LA0) / DLA).astype(int), np.floor((lo + m - LO0) / DLO).astype(int); J, I = np.meshgrid(j, i, indexing='ij'); ok = (J >= 0) & (J < NLA) & (I >= 0) & (I < NLO) & (a > 0); k = J[ok] * NLO + I[ok]; v = a[ok]
            n += np.bincount(k, minlength=n.size); w += np.bincount(k, v == 10, n.size); f += np.bincount(k, (v == 80) | (v == 90), n.size)
    B = lambda x: base64.b64encode(np.where(n >= 100, (x / np.maximum(n, 1) * 100).round(), 255).astype('u1').tobytes()).decode()
    json.dump({'gitter': [LA0, DLA, NLA, LO0, DLO, NLO], 'wald': B(w), 'nass': B(f), 'quelle': '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium'}, open(sys.argv[1], 'w')); print('Wald im Mittel', round(100 * w.sum() / n.sum()), '%')
