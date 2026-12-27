"""Holt die eigenen Flüge von WeGlide (persönlicher Schlüssel, nur lesend) und hebt ihre Flugspuren im Ordner weglide auf diesem Rechner auf (nicht im Repository).
Der Schlüssel liegt im Schlüsselbund von macOS, wie der von SoaringSpot. Einrichten: security add-generic-password -U -a "$USER" -s segelflug-weglide -w
Beschreibung: https://docs.weglide.org/creators/developers.html (60 Abrufe je Tag)"""
import datetime as dt, json, os, re, subprocess, threading, time, urllib.parse
from soaringspot import Fehler, schluessel

DIENST = 'segelflug-weglide'; API = 'https://api.weglide.org/v1/'; GRENZE = 50   # Abstand zu den 60 von WeGlide
ORDNER = os.environ.get('SEGEL_WEGLIDE') or f'{os.path.dirname(os.path.dirname(os.path.abspath(__file__)))}/weglide'
sperre = threading.RLock()

def lies(name, leer):
    try:
        with open(f'{ORDNER}/{name}') as f: return json.load(f)
    except (OSError, ValueError): return leer
def schreib(name, o):
    os.makedirs(ORDNER, exist_ok=True); p = f'{ORDNER}/{name}'
    with open(p + '.neu', 'w') as f: json.dump(o, f, separators=(',', ':'))
    os.replace(p + '.neu', p)

def curl(url, k):                             # Schlüssel nur über die Standardeingabe, ohne Weiterleitungen
    r = subprocess.run(['curl', '-sS', '-m', '60', '--proto', '=https', '--max-filesize', '20000000', '-A', 'segelflug-wetterfenster/1.0', '-w', '\n%{http_code}', '-K', '-', url],
                       input=f'header = "X-API-Key: {k}"\n'.encode(), capture_output=True)
    if r.returncode: raise Fehler('offline')
    t, _, code = r.stdout.rpartition(b'\n'); return int(code), t

def api(pfad):
    k = schluessel(DIENST, r'[A-Za-z0-9_.\-]{12,200}'); heute = dt.datetime.now(dt.timezone.utc).date().isoformat(); z = lies('abrufe.json', {})
    n = z.get('n', 0) if z.get('tag') == heute else 0
    if n >= GRENZE: raise Fehler('kontingent')
    schreib('abrufe.json', {'tag': heute, 'n': n + 1}); code, t = curl(API + pfad, k)
    if code != 200: raise Fehler({401: 'abgelehnt', 403: 'abgelehnt', 404: 'nicht_da', 429: 'kontingent'}.get(code, 'dienst'))
    try: return json.loads(t)
    except ValueError: raise Fehler('dienst')

def name(x): return x.get('name') if isinstance(x, dict) else None
def fluege(tag, neu=False):
    """Eigene Flüge eines Tages. Nur Nummer, Tag, Startplatz und Flugzeug werden behalten, nichts über andere Piloten."""
    try: d = dt.date.fromisoformat(tag)
    except ValueError: raise Fehler('anfrage')
    nutzer = lies('nutzer.json', {}).get('id')
    if not nutzer: raise Fehler('nutzer_fehlt')
    T = lies('tage.json', {}); T = T if T.get('nutzer') == nutzer else {'nutzer': nutzer, 'tage': {}}; z = T['tage'].get(tag)
    if z and not neu and (z['fluege'] or time.time() - z['wann'] < 600): return z
    L = api('flight?' + urllib.parse.urlencode({'user_id_in': nutzer, 'scoring_date_start': tag, 'scoring_date_end': tag, 'limit': 50}))
    if not isinstance(L, list): raise Fehler('dienst')
    F = [{'id': int(x['id']), 'tag': tag, 'platz': name(x.get('takeoff_airport')), 'flugzeug': name(x.get('aircraft'))} for x in L if isinstance(x, dict) and str(x.get('id', '')).isdigit() and str(x.get('scoring_date', ''))[:10] == d.isoformat()]
    if L and not F: raise Fehler('dienst')    # Antwort anders als erwartet: lieber melden als "kein Flug"
    T['tage'][tag] = {'fluege': F, 'wann': time.time()}; schreib('tage.json', T); return T['tage'][tag]

def spur(id_):
    """Flugspur aus der Schnittstelle. Die originale IGC-Datei liegt hinter einer Browserprüfung, die ein Programm nicht umgehen soll."""
    if not re.fullmatch(r'\d{1,12}', id_): raise Fehler('anfrage')
    f = next((f for z in lies('tage.json', {}).get('tage', {}).values() for f in z['fluege'] if str(f['id']) == id_), None)
    if not f: raise Fehler('anfrage')         # nur Flüge aus der eigenen Liste
    s = lies(f'{id_}.json', None)
    if s: return s
    d = api(f'flightdata/{id_}')
    try:
        T, A, C = d['time'], d['alt'], d['geom']['coordinates']; n = len(C); a, b = T[0], T[-1]
        if len(T) != len(A) or n < 100 or not b > a or any(y <= x for x, y in zip(T, T[1:])): raise ValueError
        P, k = [], 0; mitternacht = a // 86400 * 86400
        for i, c in enumerate(C):             # Orte sind dichter als Zeit und Höhe und gleichmäßig über den Flug verteilt
            z = a + (b - a) * i / (n - 1)
            while k < len(T) - 2 and T[k + 1] < z: k += 1
            q = min(1, max(0, (z - T[k]) / (T[k + 1] - T[k]))); P.append([round(z - mitternacht, 1), float(c[1]), float(c[0]), round(A[k] + (A[k + 1] - A[k]) * q, 1)])
    except (KeyError, IndexError, TypeError, ValueError): raise Fehler('dienst')
    s = {'date': f['tag'], 'type': f['flugzeug'] or '', 'p': P}; schreib(f'{id_}.json', s); return s

def kennzeichen(id_):                         # Wettbewerbskennzeichen des eigenen Flugs, einmal je Flug
    s = spur(id_)
    if 'kz' not in s:
        d = api(f'flightdetail/{id_}'); s['kz'] = str((d or {}).get('competition_id') or '')[:4] if isinstance(d, dict) else ''; schreib(f'{id_}.json', s)
    return {'kz': s['kz']}

def antwort(weg, q):
    with sperre:
        if weg == 'tag': return fluege(q.get('tag', ''), q.get('neu') == '1')
        if weg == 'spur': return spur(q.get('id', ''))
        if weg == 'kennzeichen': return kennzeichen(q.get('id', ''))
        raise Fehler('anfrage')
def nutzer(o):
    m = re.fullmatch(r'\s*(?:https://(?:www\.)?weglide\.org/user/)?(\d{1,9})/?\s*', str(o.get('nutzer', ''))) if isinstance(o, dict) else None
    if not m: raise Fehler('nutzer_form')
    with sperre: schreib('nutzer.json', {'id': int(m[1])})
    return {'ok': True}
