"""Flugbuch: hebt Prognosen vor dem Flug unveränderlich auf und legt das Ergebnis getrennt daneben. Alles bleibt im Ordner flugbuch auf diesem Rechner (nicht im Repository).
Jede Prognose ist eine eigene, schreibgeschützte Datei mit Zeitstempel und Rechenversion vom Server. Ergebnisse dürfen sich ändern (vorläufige Wertung), jede Fassung bleibt erhalten."""
import datetime as dt, glob, hashlib, json, os, re, threading, time

HIER = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ORDNER = os.environ.get('SEGEL_FLUGBUCH') or f'{HIER}/flugbuch'
RECHNUNG = ['web/core.js', 'web/wettbewerb.js', 'web/briefing.js', 'web/luftraum.js', 'web/gliders.js', 'web/flugbuch.js', 'web/daten.js', 'daten/modelle.py', 'daten/raster.py']
sperre = threading.RLock()

class Fehler(Exception): pass

def version():
    h = hashlib.sha256()
    for f in RECHNUNG:
        with open(f'{HIER}/{f}', 'rb') as d: h.update(d.read())
    return h.hexdigest()[:12]

def schreib(pfad, o):                         # erst vollständig schreiben, dann einhängen: nie halbe Dateien, nie überschreiben
    os.makedirs(os.path.dirname(pfad), exist_ok=True); neben = f'{pfad}.{os.getpid()}.{threading.get_ident()}.neu'
    with open(neben, 'w') as f: json.dump(o, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False); f.flush(); os.fsync(f.fileno())
    os.chmod(neben, 0o444)
    try: os.link(neben, pfad)
    finally: os.unlink(neben)

def lies(pfad):
    try:
        with open(pfad) as f: return json.load(f)
    except (OSError, ValueError): return None

def feld(o, k, muster):
    v = o.get(k)
    if not isinstance(v, str) or not re.fullmatch(muster, v): raise Fehler('anfrage')
    return v

def prognose(o):
    tag = feld(o, 'tag', r'\d{4}-\d\d-\d\d'); gr = feld(o, 'gruppe', r'[a-z0-9_-]{1,80}'); art = feld(o, 'art', 'frei|wettbewerb'); kenn = feld(o, 'schluessel', r'[\s\S]{1,20000}')
    try: tag_ = dt.date.fromisoformat(tag)
    except ValueError: raise Fehler('anfrage')
    if any(not isinstance(o.get(k), dict) for k in ('platz', 'strecke', 'modellstand', 'kennwerte')) or not isinstance(o.get('grenze'), (int, float)): raise Fehler('anfrage')
    jetzt = time.time()
    if tag_ < dt.date.today() - dt.timedelta(days=1): raise Fehler('vorbei')   # ein Tag Spielraum für Zeitzonen, ob rechtzeitig, entscheidet die Uhrzeit
    v = version(); h = hashlib.sha256(f'{gr}|{v}|{kenn}'.encode()).hexdigest()[:10]
    with sperre:
        alt = glob.glob(f'{ORDNER}/prognosen/{tag}_*_{h}.json')
        if alt: return {'id': os.path.basename(alt[0])[:-5], 'neu': False}
        id_ = f'{tag}_{time.strftime("%Y%m%dT%H%M%S", time.gmtime(jetzt))}_{h}'
        schreib(f'{ORDNER}/prognosen/{id_}.json', {**o, 'id': id_, 'art': art, 'gespeichert': jetzt, 'rechenversion': v}); return {'id': id_, 'neu': True}

def ergebnis(o):
    gr = feld(o, 'gruppe', r'[a-z0-9_-]{1,80}'); q = feld(o, 'quelle', 'soaringspot|igc|eingabe'); w = o.get('werte')
    if not isinstance(w, dict): raise Fehler('anfrage')
    with sperre:
        L = sorted(glob.glob(f'{ORDNER}/ergebnisse/{gr}.{q}.*.json')); alt = lies(L[-1]) if L else None
        if alt and alt['werte'] == w: return {'neu': False}
        jetzt = time.time(); schreib(f'{ORDNER}/ergebnisse/{gr}.{q}.{int(jetzt * 1000)}.json', {'gruppe': gr, 'quelle': q, 'werte': w, 'gespeichert': jetzt}); return {'neu': True}

def liste():
    P = [x for x in (lies(p) for p in sorted(glob.glob(f'{ORDNER}/prognosen/*.json'))) if x]; E = {}
    for p in sorted(glob.glob(f'{ORDNER}/ergebnisse/*.json')):
        e = lies(p)
        if e: E.setdefault(e['gruppe'], {})[e['quelle']] = {**e['werte'], 'gespeichert': e['gespeichert']}
    return {'prognosen': [{k: v for k, v in x.items() if k not in ('felder', 'schluessel', 'sweep', 'verlauf')} for x in P], 'ergebnisse': E, 'ordner': ORDNER}

def antwort(weg, o=None):
    if weg == 'liste' and o is None: return liste()
    if isinstance(o, dict) and weg in ('prognose', 'ergebnis'): return (prognose if weg == 'prognose' else ergebnis)(o)
    raise Fehler('anfrage')
