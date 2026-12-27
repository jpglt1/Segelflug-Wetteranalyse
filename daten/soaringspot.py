"""Liest Wettbewerbe, Klassen und Aufgaben über die offizielle Schnittstelle von SoaringSpot (persönlicher Schlüssel, nur lesend).
Der Schlüssel liegt im Schlüsselbund von macOS und wird bei jedem Abruf dort gelesen. Er steht nie in einer Datei, in der Prozessliste oder in einer Antwort.
Einrichten: security add-generic-password -U -a "$USER" -s segelflug-soaringspot -w
Beschreibung: http://download.naviter.com/soaringspot/api/public-api-key.html"""
import json, re, statistics, subprocess, threading, time, urllib.parse

DIENST = 'segelflug-soaringspot'; BASIS = 'https://api.soaringspot.com/v1/'
FRISCH = 60                                   # s: SoaringSpot bittet um höchstens eine Abfrage je Minute und Klasse
REL = 'http://api.soaringspot.com/rel/'
speicher, sperre, zuletzt = {}, threading.Lock(), [0.0]

class Fehler(Exception): pass

def schluessel(dienst=DIENST, muster=r'ssb_[A-Za-z0-9]{20,80}'):
    r = subprocess.run(['/usr/bin/security', 'find-generic-password', '-s', dienst, '-w'], capture_output=True, text=True, timeout=60)
    if r.returncode == 44: raise Fehler('schluessel_fehlt')
    if r.returncode: raise Fehler('schluesselbund')
    k = r.stdout.strip()
    if not re.fullmatch(muster, k): raise Fehler('schluessel_form')
    return k

def curl(url, k):                             # Kopfzeile über die Standardeingabe, damit der Schlüssel nicht in der Prozessliste steht
    r = subprocess.run(['curl', '-sS', '-m', '100', '--proto', '=https', '--max-filesize', '8000000', '-A', 'segelflug-wetterfenster/1.0', '-H', 'Accept: application/hal+json, application/xml', '-w', '\n%{http_code}', '-K', '-', url],
                       input=f'header = "Authorization: Bearer {k}"\n'.encode(), capture_output=True)
    if r.returncode: raise Fehler('offline')
    t, _, code = r.stdout.rpartition(b'\n')
    try: return int(code), t.decode('utf-8-sig')
    except UnicodeDecodeError: return int(code), t.decode('cp1252', 'replace')  # ältere Luftraumdateien

def hole(pfad):
    """(Text oder None bei 404, Abrufzeit). Fehler werden nicht gespeichert."""
    with sperre:                              # nacheinander, höchstens etwa vier Anfragen je Sekunde
        z = speicher.get(pfad)
        if z and time.time() - z[1] < FRISCH: return z
        k = schluessel(); time.sleep(max(0, zuletzt[0] + .25 - time.time())); code, t = curl(BASIS + pfad, k); zuletzt[0] = time.time()
        if code == 404: t = None
        elif code != 200: raise Fehler({401: 'abgelehnt', 403: 'gesperrt', 429: 'zuviel'}.get(code, 'dienst'))
        if len(speicher) > 200: speicher.clear()
        speicher[pfad] = (t, time.time()); return speicher[pfad]

def js(pfad):
    t, wann = hole(pfad)
    try: return (json.loads(t) if t is not None else None), wann
    except ValueError: raise Fehler('dienst')

def antwort(weg, q):
    """weg: wettbewerbe, klasse, aufgabe, wertung (nur zusammengefasst, dazu die Zeile des eigenen Kennzeichens), dateien (Lufträume eines Wettbewerbs) oder luftraum (Inhalt einer OpenAir-Datei). Aus dem Browser kommen nur ein Suchtext oder eine Zahl, nie eine Adresse."""
    if weg == 'wettbewerbe':
        s = re.sub(r'[%_\\\x00-\x1f]', ' ', q.get('q', '')).strip()[:60]
        d, wann = js('contests?' + urllib.parse.urlencode({'name': '%' + re.sub(r'\s+', '%', s) + '%', 'limit': 30}) if s else '')
        L = ((d or {}).get('_embedded') or {}).get(REL + 'contests') or []
        return {'stand': wann, 'wettbewerbe': [c for c in L if c.get('category') not in ('hang_glider', 'paraglider')]}
    if not re.fullmatch(r'\d{1,12}', q.get('id', '')): raise Fehler('anfrage')
    if weg == 'klasse':
        d, wann = js(f'classes/{q["id"]}/tasks')
        return {'stand': wann, 'aufgaben': ((d or {}).get('_embedded') or {}).get(REL + 'tasks') or []}
    if weg == 'aufgabe':                      # Anmerkungen stehen nur in der einzelnen Aufgabe, Höhengrenzen und Änderungen nur in der XML-Datei
        d, wann = js(f'tasks/{q["id"]}'); xml, w2 = hole(f'tasks/{q["id"]}/download')
        return {'stand': min(wann, w2), 'aufgabe': d, 'xml': xml}
    if weg == 'wertung':                      # andere Teilnehmer gehen nur in Mittelwert und Anzahl ein, ihre Einzelwerte verlassen diese Funktion nicht
        a, _ = js(f'tasks/{q["id"]}'); d, wann = js(f'tasks/{q["id"]}/results'); L = ((d or {}).get('_embedded') or {}).get(REL + 'results') or []; kz = q.get('kz', '').strip().upper()
        S = [x for x in L if x.get('scored_start')]; Z = [x for x in S if (x.get('scored_speed') or 0) > 0]; med = lambda k, f: round(statistics.median(x[k] for x in Z) * f, 1) if Z else None; eigen = None
        for x in L:
            c = (x.get('_embedded') or {}).get(REL + 'contestant') or {}
            if kz and str(c.get('contestant_number') or '').strip().upper() == kz: eigen = {'kmh': round((x.get('scored_speed') or 0) * 3.6, 1), 'km': round((x.get('scored_distance') or 0) / 1000, 1), 'ziel': (x.get('scored_speed') or 0) > 0, 'abflug': x.get('scored_start'), 'ankunft': x.get('scored_finish'), 'abflughoehe': round(x['start_altitude']) if x.get('start_altitude') else None, 'rang': x.get('rank'), 'index': c.get('handicap'), 'flugzeug': c.get('aircraft_model')}
        return {'stand': wann, 'status': (a or {}).get('result_status'), 'gestartet': len(S), 'imZiel': len(Z), 'median': med('scored_speed', 3.6), 'medianKm': med('scored_distance', .001), 'eigen': eigen}
    if weg == 'dateien':
        d, wann = js(f'contests/{q["id"]}/downloads')
        L = ((d or {}).get('_embedded') or {}).get(REL + 'downloads') or []
        return {'stand': wann, 'dateien': [{k: x.get(k) for k in ('id', 'name', 'format', 'updated_at', 'active')} for x in L if str(x.get('format', '')).startswith('airspace/')]}
    if weg == 'luftraum':
        t, wann = hole(f'contests/{q["id"]}/download'); return {'stand': wann, 'text': t}
    raise Fehler('anfrage')
