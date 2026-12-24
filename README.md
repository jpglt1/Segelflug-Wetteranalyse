# Segelflug Wetterfenster

Webseite für Segelflieger: vergleicht sechs Wettermodelle, zeigt je Tag Thermikfenster und Potenzial, sucht im freien Flug die größte Strecke und bewertet Wettbewerbsaufgaben nach Abflugzeit. Gerechnet wird für jeden Platz zwischen 39° und 57° Nord, 7° West und 22° Ost.

**Keine Flugwetterberatung.** Lufträume, NOTAM, Hangflug, Wellen und Talwinde sind nicht berücksichtigt.

## Aufbau
- `web/` ist die Webseite, ohne Bauschritt. `core.js` rechnet Polare, Potenzial und Strecken, `daten.js` lädt die Rasterdaten, `igc.js` wertet eigene Flüge im Browser aus.
- `daten/raster.py` rechnet die Wetterdaten nach `web/daten/` (nicht eingecheckt), `daten/modelle.py` liest die Modelle, `daten/gebiet.py` legt das Raster fest.
- `daten/plaetze.json`: Plätze mit eigener Rechnung am nächsten Gitterpunkt. Alle anderen werden aus dem 30-km-Raster gemittelt. Ein Platz mehr ist eine Zeile mehr, `id` nur aus Kleinbuchstaben und Ziffern.
- `web/gelaende/` und `daten/land.txt` ändern sich nur mit dem Raster: `python3 daten/gelaende.py`.
- `.github/workflows/webseite.yml` rechnet täglich um 6:07 und 11:07 Uhr deutscher Zeit und um 19:07 Uhr UTC und veröffentlicht über GitHub Pages.

## Einrichten
Settings, Pages, Source: "GitHub Actions". Danach unter Actions den Workflow mit "Run workflow" starten.
GitHub schaltet Zeitpläne ab, wenn 60 Tage lang nichts am Repository geändert wurde. Unter Actions lässt sich der Workflow wieder einschalten.

## Lokal ausführen
```
pip install -r daten/requirements.txt
python3 daten/raster.py web/daten
python3 -m http.server -d web
```
Vergangene Tage: `python3 daten/raster.py web/daten --date 2026-07-11 --days 5`

## Datenschutz
IGC-Dateien und Einstellungen bleiben im Browser. Keine Flugdaten, Schlüssel oder persönlichen Angaben einchecken.

## Quellen
- Modelldaten: [Open-Meteo](https://open-meteo.com/) Open Data auf AWS (CC BY 4.0), aus DWD ICON, Météo-France AROME, ECMWF IFS und NOAA GFS, weiterverarbeitet.
- Gelände: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen). Flugplätze: [OurAirports](https://ourairports.com/data/).
- `web/gliders.js` ist aus dem Polarenspeicher von [XCSoar](https://github.com/XCSoar/XCSoar) abgeleitet, das unter GPL-2.0-or-later steht.
- Schrift: Barlow, SIL Open Font License, siehe `web/schrift/`.
