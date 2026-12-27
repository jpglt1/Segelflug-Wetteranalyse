"""Startet die App nur auf diesem Rechner. Wetterdaten werden nur mit --neu gerechnet, nie von selbst.
Aufruf: ./start.command [--neu [--gebiet namibia]] [--luftraum] [--landewiesen] [--ohne-browser]"""
import argparse, functools, http.server, json, os, shutil, subprocess, sys, threading, time, urllib.parse, urllib.request, webbrowser

HIER = os.path.dirname(os.path.abspath(__file__))
WEB = f'{HIER}/web'; DATEN = f'{WEB}/daten'
PORT = 8765                              # fest: Der Browser merkt sich Einstellungen je Adresse
URL = f'http://127.0.0.1:{PORT}/'
sys.path.insert(0, f'{HIER}/daten'); import flugbuch, soaringspot, weglide

class Seite(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
    def eigen(self, streng=False):            # Nur die eigene Seite darf fragen, sonst könnten fremde Seiten im Browser das Kontingent verbrauchen oder Einträge schreiben
        s = self.headers.get('Sec-Fetch-Site', '' if streng else 'same-origin'); H = (f'127.0.0.1:{PORT}', f'localhost:{PORT}')
        return self.headers.get('Host') in H and s == 'same-origin' and self.headers.get('Origin', f'http://{H[0]}') in [f'http://{h}' for h in H]
    def antworte(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def buch(self, f):
        try: o = f()
        except (flugbuch.Fehler, soaringspot.Fehler) as e: o = {'fehler': str(e)}
        except (OSError, ValueError, TypeError): o = {'fehler': 'speichern'}
        self.antworte(o)
    def do_POST(self):
        n = self.headers.get('Content-Length', ''); n = int(n) if n.isdigit() else 0
        if not (self.path.startswith('/api/fb/') or self.path == '/api/wg/nutzer') or not self.eigen(True) or self.headers.get_content_type() != 'application/json' or not 0 < n <= 3_000_000: self.close_connection = True; return self.send_error(403)
        d = self.rfile.read(n)
        if self.path == '/api/wg/nutzer': return self.buch(lambda: weglide.nutzer(json.loads(d)))
        self.buch(lambda: flugbuch.antwort(self.path[8:], json.loads(d)))
    def do_GET(self):
        if not self.path.startswith('/api/'): return super().do_GET()
        if not self.eigen(): return self.send_error(403)
        if self.path == '/api/fb/liste': return self.buch(lambda: flugbuch.antwort('liste'))
        dienst = {'/api/ss/': soaringspot, '/api/wg/': weglide}.get(self.path[:8])
        if not dienst: return self.send_error(404)
        u = urllib.parse.urlsplit(self.path)
        try: o = dienst.antwort(u.path[8:], dict(urllib.parse.parse_qsl(u.query)))
        except soaringspot.Fehler as e: o = {'fehler': str(e)}
        except Exception: o = {'fehler': 'dienst'}
        self.antworte(o)

def stand():
    try:
        with open(f'{DATEN}/index.json') as f: return json.load(f)
    except (OSError, ValueError): return None

def rechnen(gebiet='europa'):
    """Rechnet in einen Nebenordner und tauscht erst nach Erfolg, damit nie halbe Daten angezeigt werden."""
    ziel = DATEN if gebiet == 'europa' else f'{DATEN}-{gebiet}'; neu, alt = f'{ziel}.neu', f'{ziel}.alt'
    shutil.rmtree(neu, ignore_errors=True)
    if subprocess.run([sys.executable, f'{HIER}/daten/raster.py', neu], env={**os.environ, 'SEGEL_GEBIET': gebiet}).returncode or not os.path.exists(f'{neu}/index.json'):
        shutil.rmtree(neu, ignore_errors=True); return False
    if gebiet == 'europa':  # Bodenfeuchte ist nur ein Hinweis, ein Fehler hält die Wetterdaten nicht auf
        if subprocess.run([sys.executable, f'{HIER}/daten/boden.py', f'{neu}/boden.json']).returncode: print('Die Bodenfeuchte fehlt in diesem Lauf.', flush=True)
    shutil.rmtree(alt, ignore_errors=True)
    if os.path.exists(ziel): os.rename(ziel, alt)
    os.rename(neu, ziel); shutil.rmtree(alt, ignore_errors=True); return True

def laeuft():
    try:
        with urllib.request.urlopen(URL, timeout=2) as r: return 'Segelflug' in r.read(5000).decode('utf-8', 'replace')
    except OSError: return False

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--neu', action='store_true', help='Wetterdaten neu rechnen, dauert bis zu 40 Minuten')
    ap.add_argument('--gebiet', choices=['europa', 'namibia'], default='europa', help='Gebiet für --neu')
    ap.add_argument('--luftraum', action='store_true', help='Lufträume neu holen, dauert etwa eine halbe Minute')
    ap.add_argument('--landewiesen', action='store_true', help='CUPX-Dateien aus dem Ordner landewiesen einlesen')
    ap.add_argument('--ohne-browser', action='store_true')
    a = ap.parse_args(); auf = (lambda: None) if a.ohne_browser else (lambda: webbrowser.open(URL))
    for an, f in ((a.luftraum, 'luftraum'), (a.landewiesen, 'landewiesen')):
        if an and subprocess.run([sys.executable, f'{HIER}/daten/{f}.py']).returncode: print('Gescheitert, vorhandene Daten bleiben erhalten.')
    try: srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Seite, directory=WEB))
    except OSError:
        if laeuft(): print('Die App läuft schon:', URL); auf(); return
        sys.exit(f'Anschluss {PORT} ist von einem anderen Programm belegt.')
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    I = stand()
    print('App:', URL, '\n' + ('Wetterdaten vom ' + time.strftime('%d.%m.%Y %H:%M', time.localtime(I['generated'])) if I else 'Keine aktuellen Wetterdaten, die Rückblicke funktionieren.'), flush=True); auf()
    try:
        if a.neu:
            print('Neue Wetterdaten werden gerechnet, das dauert bis zu 40 Minuten.', flush=True)
            if rechnen(a.gebiet): print('Fertig. Lade die Seite im Browser neu.', flush=True)
            else: print('Die Berechnung ist gescheitert (Internetverbindung?).', 'Vorhandene Daten bleiben erhalten.', flush=True)
        print('Beenden: ctrl+C oder dieses Fenster schließen.', flush=True)
        while True: time.sleep(3600)
    except KeyboardInterrupt: print('\nBeendet.')
if __name__ == '__main__': main()
