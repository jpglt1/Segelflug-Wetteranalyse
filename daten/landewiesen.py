"""Liest die CUPX-Dateien von landewiesen.streckenflug.at und schreibt web/landewiesen.json. Nur für den eigenen Rechner: nicht einchecken, die Weitergabe ist nicht geklärt.
Aufruf: python3 daten/landewiesen.py [ORDNER]      Vorgabe: der Ordner landewiesen neben diesem Projekt
Je Feld: Name, Kategorie, Prüfjahr, Breite, Länge, Höhe m, Bahnrichtung, Bahnlänge m, Beschreibung"""
import collections, csv, glob, io, json, os, re, sys, zipfile
HIER = os.path.dirname(os.path.abspath(__file__)); ZIEL = f'{HIER}/../web/landewiesen.json'

def grad(s):
    m = re.fullmatch(r'(\d{2,3})(\d{2}\.\d+)([NSEW])', s.strip())
    return round((int(m[1]) + float(m[2]) / 60) * (-1 if m[3] in 'SW' else 1), 5)
def zahl(s):
    m = re.match(r'\s*(-?[\d.]+)\s*(ft|m)?', s or ''); return round(float(m[1]) * (.3048 if m[2] == 'ft' else 1)) if m else None

def main():
    ordner = sys.argv[1] if len(sys.argv) > 1 else f'{HIER}/../../landewiesen'
    aus, schlecht = {}, 0
    for f in sorted(glob.glob(f'{ordner}/*.cup*')):
        b = open(f, 'rb').read()
        if zipfile.is_zipfile(io.BytesIO(b)):                  # CUPX: zwei aneinandergehängte Zip-Archive, das letzte enthält POINTS.CUP
            z = zipfile.ZipFile(io.BytesIO(b)); b = z.read(next(n for n in z.namelist() if n.lower().endswith('.cup')))
        try: t = b.decode('utf-8-sig')
        except UnicodeDecodeError: t = b.decode('cp1252')
        n = 0
        for r in csv.DictReader(io.StringIO(re.split(r'-{3,}\s*Related Tasks', t)[0])):
            try: la, lo = grad(r['lat']), grad(r['lon'])
            except (TypeError, KeyError): schlecht += 1; continue
            m = re.search(r'\s*\(Kat ([A-Z])\s*(\d{4})?\)', r['name'])
            name = re.sub(r'\s*\(Kat [^)]*\)', '', r['name']).strip()
            aus[r['code'] or (la, lo)] = [name, m[1] if m else '?', int(m[2]) if m and m[2] else None, la, lo, zahl(r['elev']), zahl(r['rwdir']), zahl(r['rwlen']), (r['desc'] or '')[:200]]; n += 1
        print(os.path.basename(f), n)
    if not aus: sys.exit(f'Keine Felder in {ordner} gefunden')
    json.dump(list(aus.values()), open(ZIEL, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(len(aus), 'Felder, nicht lesbar:', schlecht, collections.Counter(v[1] for v in aus.values()), sorted(collections.Counter(v[2] or 0 for v in aus.values()).items()), 'ohne Höhe:', sum(v[5] is None for v in aus.values()))
if __name__ == '__main__': main()
