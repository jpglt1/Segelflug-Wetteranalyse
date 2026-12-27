"""Holt die eigenen Flüge von WeGlide (persönlicher Schlüssel, nur lesend) und hebt die IGC-Dateien im Ordner weglide auf diesem Rechner auf (nicht im Repository).
Der Schlüssel liegt im Schlüsselbund von macOS, wie der von SoaringSpot. Einrichten: security add-generic-password -U -a "$USER" -s segelflug-weglide -w
Beschreibung: https://docs.weglide.org/creators/developers.html (60 Abrufe je Tag, IGC nur für eigene Flüge)"""
import datetime as dt, json, os, re, subprocess, threading, time, urllib.parse
from soaringspot import Fehler, schluessel

DIENST = 'segelflug-weglide'; API = 'https://api.weglide.org/v1/'; DATEIEN = 'https://weglidefiles.b-cdn.net/'; GRENZE = 50   # Abstand zu den 60 von WeGlide
ORDNER = os.environ.get('SEGEL_WEGLIDE') or f'{os.path.dirname(os.path.dirname(os.path.abspath(__file__)))}/weglide'
sperre = threading.RLock()

def lies(name, leer):
    try:
        with open(f'{ORDNER}/{name}') as f: return json.load(f)
    except (OSError, ValueError): return leer
def schreib(name, b):
    os.makedirs(ORDNER, exist_ok=True); p = f'{ORDNER}/{name}'
    with open(p + '.neu', 'wb') as f: f.write(b if isinstance(b, bytes) else json.dumps(b).encode())
    os.replace(p + '.neu', p)

def curl(url, k=None):                        # Schlüssel nur an api.weglide.org und nur über die Standardeingabe, ohne Weiterleitungen
    r = subprocess.run(['curl', '-sS', '-m', '60', '--proto', '=https', '--max-filesize', '20000000', '-A', 'segelflug-wetterfenster/1.0', '-w', '\n%{http_code}', '-K', '-', url],
                       input=f'header = "X-API-Key: {k}"\n'.encode() if k else b'', capture_output=True)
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

def igc(id_):
    if not re.fullmatch(r'\d{1,12}', id_): raise Fehler('anfrage')
    p = f'{ORDNER}/{id_}.igc'
    if not os.path.exists(p):
        d = api(f'flightdetail/{id_}'); f = d.get('igc_file') if isinstance(d, dict) else None; f = f.get('file') if isinstance(f, dict) else None
        if not f: raise Fehler('nicht_eigen')
        if not isinstance(f, str) or not re.fullmatch(r'[\w][\w./ -]{0,300}', f, re.A) or '..' in f: raise Fehler('dienst')
        code, b = curl(DATEIEN + urllib.parse.quote(f))
        if code != 200 or not re.search(rb'^B\d{6}\d{7}[NS]', b, re.M): raise Fehler('dienst')
        schreib(f'{id_}.igc', b)
    with open(p, 'rb') as f: return {'text': f.read().decode('latin1')}

def antwort(weg, q):
    with sperre:
        if weg == 'tag': return fluege(q.get('tag', ''), q.get('neu') == '1')
        if weg == 'igc': return igc(q.get('id', ''))
        raise Fehler('anfrage')
def nutzer(o):
    m = re.fullmatch(r'\s*(?:https://(?:www\.)?weglide\.org/user/)?(\d{1,9})/?\s*', str(o.get('nutzer', ''))) if isinstance(o, dict) else None
    if not m: raise Fehler('nutzer_form')
    with sperre: schreib('nutzer.json', {'id': int(m[1])})
    return {'ok': True}
