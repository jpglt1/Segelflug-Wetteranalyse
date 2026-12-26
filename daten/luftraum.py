"""Holt die Lufträume von openAIP (öffentlicher Export ohne Anmeldung, CC BY-NC 4.0) und schreibt web/luftraum.json.
Aufruf: python3 daten/luftraum.py [--land DE,AT]
Je Luftraum: n Name, k Art, lo/hi Grenzen in m, g Bit 1 = lo über Grund, Bit 2 = hi über Grund, w Wochentage (Bit 0 = Montag, 0 = nur nach NOTAM), p Ring [lon, lat, ...]
Art: A B C D CTR = Freigabe nötig, R P T = gesperrt oder beschränkt, TMZ = Transponder, RMZ = Funk, Q = Gefahrengebiet, ATZ = Platzzone"""
import argparse, collections, html, json, math, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from gebiet import LA0, DLA, NLA, LO0, DLO, NLO

HIER = os.path.dirname(os.path.abspath(__file__)); ZIEL = f'{HIER}/../web/luftraum.json'
LAENDER = 'AD AL AT BA BE CH CZ DE DK ES FR GB HR HU IE IT LI LT LU LV ME MK NL PL PT RO RS SE SI SK'.split()
PFLICHT = {'DE', 'AT', 'CH', 'FR', 'NL', 'BE', 'CZ', 'PL', 'IT', 'DK'}
HOCH = 7000                                   # m, darüber fliegt hier niemand
BOX = (LO0 - .5, LA0 - .5, LO0 + DLO * NLO + .5, LA0 + DLA * NLA + .5)
TAGE = {'MO': 0, 'TU': 1, 'WE': 2, 'TH': 3, 'FR': 4, 'SA': 5, 'SU': 6}
ART = {1: 'R', 3: 'P', 8: 'T', 9: 'T', 31: 'T', 2: 'Q', 5: 'TMZ', 6: 'RMZ', 13: 'ATZ', 14: 'ATZ'}
FREI = {10, 11, 12, 21, 28, 29, 32, 33}       # FIR, ADIZ, Segelflugsektor, Sportgebiet, Naturschutz, Sichtflugkorridor, FIS

def hole(url):                                # curl nutzt die Zertifikate des Systems, Python auf dem Mac hat keine eigenen
    return subprocess.run(['curl', '-sSfL', '--retry', '2', '-m', '90', url], check=True, capture_output=True).stdout

def land(c):
    for seite in range(1, 6):
        t = html.unescape(hole(f'https://www.openaip.net/data/exports?country={c}&page={seite}').decode())
        m = re.search(rf'https://s3\.openaip\.net/openaip-system-exports/{c.lower()}_asp\.json[^"\s<>\\]*', t)
        if m: return json.loads(hole(m[0]))
        if f'/{c.lower()}_' not in t: break
    return None

def art(x):
    t, k = x.get('type'), x.get('icaoClass')
    if t in FREI or x['name'].startswith('LSRGS'): return None  # LSRGS: Schweizer Gebiete für den Segelflug
    if t == 5 and x['name'].startswith('FMC'): return 'RMZ'         # Italien: Transpondercodes der Fluginformation, keine Transponderpflicht
    if t in ART: return ART[t]
    if t == 4 and k != 8 and (k is None or k > 3): return None   # Kontrollzone der Klasse E bis G braucht keine Freigabe
    if t == 4: return 'CTR'
    return 'ABCD'[k] if k is not None and k <= 3 else None

def meter(l): return round({0: 1, 1: .3048, 6: 30.48}[l['unit']] * l['value'])

def gross(x):                                 # Fläche in km²
    r = x['geometry']['coordinates'][0]; r = r[0] if x['geometry']['type'] != 'Polygon' else r
    return abs(sum((a[0] - b[0]) * (a[1] + b[1]) for a, b in zip(r, r[1:]))) / 2 * 111.2 ** 2 * math.cos(math.radians(r[0][1]))

def wochentage(x):                            # die Zeiten stehen bei openAIP nur im Namen, die Zeitfelder sind pauschal gefüllt
    n = x['name'].upper(); m = re.search(r'\b(MO|TU|WE|TH|FR|SA|SU)[A-Z]{0,2}\s*-\s*(MO|TU|WE|TH|FR|SA|SU)[A-Z]{0,2}\b', n)
    if m: a, b = TAGE[m[1]], TAGE[m[2]]; return sum(1 << d % 7 for d in range(a, (b if b >= a else b + 7) + 1))
    m = re.search(r'\b(MON|TUE|WED|THU|FRI|SAT|SUN)\b', n)
    if m: return 1 << TAGE[m[1][:2]]
    # Nur Hinweis: zeitweilige Gebiete, Schutzgebiete, militärische Übungsgebiete und Beschränkungen, die ganze Landesteile ab Bodennähe abdecken
    if x.get('type') in (8, 9, 31) or '(PA)' in n or re.match(r'(TRA|TSA|HTA|LFA|CBA)', n): return 0
    if x.get('type') == 1 and gross(x) > 4000 and meter(x['lowerLimit']) < 1000: return 0
    return 0 if x.get('byNotam') or 'NOTAM' in n else 127

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--land'); a = ap.parse_args(); L = a.land.split(',') if a.land else LAENDER
    with ThreadPoolExecutor(3) as ex:
        def eins(c):
            try: return land(c)
            except Exception as e: print(c, repr(e)[:200], flush=True); return None
        roh = dict(zip(L, ex.map(eins, L)))
    fehlt = [c for c in L if roh[c] is None]; print('Ohne Daten:', fehlt or 'keine')
    if PFLICHT & set(fehlt): sys.exit('Wichtige Länder fehlen, die alte Datei bleibt stehen')
    aus, da, jetzt = [], set(), time.strftime('%Y-%m-%dT%H:%M')
    for c in L:
        for x in roh[c] or []:
            k = art(x)
            # In Deutschland endet Klasse E bei FL 100, in den Alpen bei FL 130. Darüber beginnt Klasse C, die nicht als eigene Fläche geliefert wird
            if c == 'DE' and x.get('type') == 0 and x.get('icaoClass') == 4 and x['upperLimit']['unit'] == 6 and x['upperLimit']['value'] >= 100:
                k, fl = 'C', x['upperLimit']['value']; x = {**x, 'name': f'Klasse C ab FL {fl}', 'lowerLimit': x['upperLimit'], 'upperLimit': dict(value=660, unit=6, referenceDatum=2)}
            if not k or x['_id'] in da or (x.get('activeUntil') or '9') < jetzt: continue
            lo, hi = meter(x['lowerLimit']), meter(x['upperLimit'])
            if lo >= HOCH or hi <= lo and x['upperLimit']['referenceDatum'] == x['lowerLimit']['referenceDatum']: continue
            G = x['geometry']
            for poly in [G['coordinates']] if G['type'] == 'Polygon' else G['coordinates']:
                r = poly[0]; X, Y = [p[0] for p in r], [p[1] for p in r]
                if max(X) < BOX[0] or min(X) > BOX[2] or max(Y) < BOX[1] or min(Y) > BOX[3]: continue
                if len(poly) > 1: print('Loch ignoriert:', c, x['name'])
                aus.append(dict(n=x['name'], c=c, k=k, lo=lo, hi=min(hi, 20000), g=(x['lowerLimit']['referenceDatum'] == 0 and lo > 0) + 2 * (x['upperLimit']['referenceDatum'] == 0),
                                w=wochentage(x), p=[round(v, 4) for p in r for v in p[:2]]))
            da.add(x['_id'])
    json.dump(dict(v=1, stand=int(time.time()), laender=[c for c in L if roh[c]], a=aus), open(ZIEL + '.neu', 'w'), separators=(',', ':'), ensure_ascii=False)
    os.replace(ZIEL + '.neu', ZIEL)
    print(len(aus), 'Lufträume,', round(os.path.getsize(ZIEL) / 1e6, 1), 'MB', collections.Counter(x['k'] for x in aus))
if __name__ == '__main__': main()
