# Segelflug Wetterfenster

App für Segelflieger: Entscheidungsbriefing aus sechs Wettermodellen. Je Zeitpunkt gibt es eine Ansicht: Tage auswählen (5 bis 3 Tage vorher), Plan A und B (2 Tage vorher), Aufgabe und Abflugfenster (Vorabend), gespeicherter Plan gegen neue Prognose, „Plan hält“ oder „Plan ändern“ (am Flugtag früh) und Auswertung nach dem Flug. Alle Ansichten haben denselben Aufbau: Urteil in einem Satz mit Tagesverlauf und Abflugfenster, höchstens drei Gründe, Sicherheit und was das Urteil kippen kann, nächster Schritt, Karte. Tabellen und Methode stehen eingeklappt unter „Einzelheiten“. Widersprechen sich die Modelle, lautet das Urteil „noch nicht entscheiden“ (`Briefing.guete`). Freigehaltene Tage liegen ebenfalls nur im Browser (`sfwFrei`). Oben stehen immer Rechenzeitpunkt, Alter der Modelldaten und die Modellauswahl; ab 12 Stunden weist die App auf neuere Läufe hin, ab 36 Stunden gilt die Prognose als veraltet. Die Reserve vor Thermikende (0 bis 2 Stunden, Vorgabe 1 Stunde) ist bei der Strecke einstellbar (`S.set.res`). Streckenideen sind grobe Spannen für die Feinplanung in anderen Diensten. Der Plan liegt nur im Browser (`localStorage`, `sfwPlan`), die Schwellen des Vergleichs stehen in `Briefing.urteil` und sind noch nicht an Flügen geprüft. Gerechnet wird für jeden Platz zwischen 39° und 57° Nord, 7° West und 22° Ost.

**Keine Flugwetterberatung.** NOTAM, Hangflug, Wellen und Talwinde sind nicht berücksichtigt.

## Aufbau
- `web/` ist die Webseite, ohne Bauschritt. `core.js` rechnet Polare, Potenzial und Strecken, `briefing.js` leitet daraus Rangfolge, Sicherheit und Hinweise je Zeitpunkt ab, `daten.js` lädt die Rasterdaten, `igc.js` wertet eigene Flüge im Browser aus.
- `web/anbieter.js` macht aus den eingetragenen Werten des Anbieters Tageswerte und Wetterfelder.
- `daten/raster.py` rechnet die Wetterdaten nach `web/daten/` (nicht eingecheckt), `daten/modelle.py` liest die Modelle, `daten/gebiet.py` legt das Raster fest.
- `daten/plaetze.json`: Plätze mit eigener Rechnung am nächsten Gitterpunkt. Alle anderen werden aus dem 30-km-Raster gemittelt. Ein Platz mehr ist eine Zeile mehr, `id` nur aus Kleinbuchstaben und Ziffern.
- `web/gelaende/` und `daten/land.txt` ändern sich nur mit dem Raster: `python3 daten/gelaende.py`.
- `daten/karte.py` schreibt die Orientierungskarte `web/karte-<gebiet>.json` (Orte, Straßen, Gewässer, Grenzen), `web/grundkarte.js` zeichnet sie, `web/karte.js` macht Karten zoombar.
- Gebiete stehen in `daten/gebiet.py`. Neben Europa gibt es das Testgebiet Namibia mit eigenem Raster, höheren Druckflächen und nur ICON, ECMWF und GFS. Gelände und Karte je Gebiet: `SEGEL_GEBIET=namibia python3 daten/gelaende.py` und `… daten/karte.py`.
- `daten/luftraum.py` holt die Lufträume von openAIP nach `web/luftraum.json`, `daten/landewiesen.py` liest CUPX-Dateien aus dem Ordner `landewiesen` neben diesem Projekt nach `web/landewiesen.json`. Beide Dateien sind nicht eingecheckt. `web/luftraum.js` rastert und fragt sie ab.
- `web/wettbewerb.js` liest Aufgaben im Format von SoaringSpot und rechnet Abflug, Sektoren und Endanflug. `daten/soaringspot.py` holt sie, `web/beispiel-wettbewerb.json` ist eine erfundene Beispielaufgabe.
- `start.command` und `start.py` starten die App auf dem eigenen Rechner.

## Stand: Entwicklung lokal, nichts online
Bis die App fertig ist, läuft sie nur auf dem eigenen Rechner. GitHub ist der Sicherungsspeicher.
- Ein Push auf `main` veröffentlicht nichts, solange `offline/` und `.github/workflows/offline.yml` unverändert bleiben (die würden nur die Offline-Seite neu ausliefern).
- **Den Workflow in `.github/workflows/webseite.yml` nicht starten.** Er stellt die App wieder online. Seine Zeitpläne und der Start bei jedem Push sind auskommentiert.

## Lokal starten
`start.command` im Finder doppelklicken, oder im Terminal `./start.command`. Nötig ist Python ab 3.12, alles Weitere richtet das Skript beim ersten Start in `.venv/` ein.
- Die App liegt unter http://127.0.0.1:8765/ und ist nur auf diesem Rechner erreichbar.
- Wetterdaten werden nie von selbst gerechnet. Zum Entwickeln genügen die Rückblicke Dinslaken und Alpen.
- `./start.command --neu` rechnet aktuelle Daten, das dauert bis zu 40 Minuten.
- `./start.command --neu --gebiet namibia` rechnet nur das Testgebiet Namibia.
- `./start.command --luftraum` holt die Lufträume neu, etwa einmal im Monat. `./start.command --landewiesen` liest neue CUPX-Dateien ein.

Vergangene Tage: `.venv/bin/python daten/raster.py web/daten --date 2026-07-11 --days 5`

Bodenfeuchte: `.venv/bin/python daten/boden.py web/daten/boden.json` holt den letzten Tag des DWD (nur Deutschland, rund 50 MB, je nach Server mehrere Minuten), `--neu` macht das mit. Für einen Rückblick: `daten/boden.py web/boden-2026-04-27.json 2026-04-27`. `web/bewuchs.json` (Wald, Gewässer und Feuchtgebiete aus ESA WorldCover) entsteht einmalig mit `daten/bewuchs.py`. Beides ist nur ein Hinweis und geht nicht in die Rechnung ein.

Schwierige Stellen sind Abschnitte mit mindestens 20 % mehr Zeit je Kilometer als im Mittel der Aufgabe oder ohne nutzbare Thermik. Umwege werden bis 30 km seitlich verglichen und erst ab 2 Minuten Gewinn in jedem Modell vorgeschlagen (`ZAEH`, `UMWEG` in `web/wettbewerb.js`). Die Schwellen sind gesetzt, nicht an Flügen geprüft.

Reihungen: Die Windregel (Mittelwind in km/h ab 35 mal Thermikhöhe in km) hat an geflogenen Strecken versagt und ist ausgeschaltet (`REIHUNG` in `web/app.js`). Der nächste Lauf speichert den Wind trotzdem je Höhe in `s/*.json` unter `wind` (10 m, sonst hPa), die App wertet ihn nicht aus.

Schnitt: Der Abzug beim Steigen (`SINK`) ist an Schnitten der freien Strecke aus WeGlide angepasst, nicht an Wettbewerbsschnitten. `fly` rechnet bis zum Ziel mit Kurbeln und kommt in Arbeitshöhe an, der Gewinn aus dem Endanflug steckt nicht im Schnitt. Wettbewerbsschnitte liegen deshalb eher über der Rechnung.

Prüfung an Wettbewerben (18-m-Klasse, mittlerer Betragsfehler am Klassenmedian in km/h): festgelegt an 7 Tagen Klix 2026, danach unverändert geprüft an 6 Tagen Klix 2025 und 4 Tagen Klippeneck 2025.

| Rechnung | Klix 2026 | Klix 2025 | Klippeneck 2025 |
|---|---|---|---|
| wie bisher | 15,1 | 15,0 | 38,4 |
| mit Endanflug | 11,3 | 15,3 | 38,6 |
| Endanflug und 0,35 m/s mehr Steigen | 8,2 (Tag ausgelassen) | 19,5 | 39,8 |

Der Zuschlag beim Steigen ist damit verworfen. Außenlander zählen im Median als langsamste; am Klippeneck kam an zwei Tagen nur die Hälfte an, nur unter Ankommern sind es dort 19,2, 17,0 und 18,2. Der Endanflug steckt fertig in `fly` (`endH` Zielhöhe, `endR` Radius des Zielkreises, `startH` mit `genau` für die tatsächliche Abflughöhe), ist aber nirgends eingeschaltet. Ohne `endH` ist das Ergebnis unverändert. Klix 2026 rechnet mit den Läufen von 0 Uhr UTC, 2025 mit dem normalen Archiv, der Unterschied betrug an Klix 2026 rund 1 km/h.

Vergangener Wettbewerbstag aus dem Prognosestand vom Morgen: `.venv/bin/python daten/rueckblick.py web/rueckblick-klix-2026-04-27.json 2026-04-27 51.2739 14.5064 Klix --box 50.3,53.7,12.3,17.1` und Eintrag in `DEMOS` (`web/app.js`). Quelle ist die Single Runs API von Open-Meteo (Läufe ab April 2026). Sie führt weniger Druckflächen als der tägliche Betrieb, die Thermikhöhe von ICON weicht dadurch meist um weniger als 200 m ab, abends auch mehr.

Tempo im Hochgebirge: Ab 1.200 m Relief im Umkreis von rund 15 km gilt von März bis September ein Monatswert (`MTN` in `web/core.js`), der mittlere Schnitt der je zehn weitesten Flüge des Tages in der Provence an 261 Tagen. Er ist an guten und schlechten Tagen gleich und für andere Gebirge nicht geprüft. Eigene Aufgaben und Wettbewerbstage rechnen mit der Thermik. Schalter: „Flugzeug und Schwellen“.

## Thermik vom Anbieter
Die Thermikprognose kommt aus SkySight, TopMeteo oder XCTherm und wird je Tag und Ort von Hand eingetragen: Beginn, Ende, Steigen, Arbeitshöhe. Einen automatischen Abruf gibt es nicht.
- Urteil, Strecken, Abflugzeiten, Wettbewerbsaufgabe und Planvergleich nutzen den Eintrag, überall gleich über die Fläche. Wind und Regen kommen aus den Wettermodellen.
- Die eigene Rechnung zeigt nur, ob sich die Wettermodelle einig sind. Weichen alle stark vom Eintrag ab, sinkt die Sicherheit auf gering.
- Einträge gehen für die nächsten sieben Tage und jeden Wettbewerbstag, auch ohne Wetterlauf. Der Wind lässt sich freiwillig von Hand eintragen und geht dann vor. Ohne beides rechnet die App ohne Wind, sagt das und setzt die Sicherheit auf gering. Regen und Modellvergleich fehlen dann.
- Ohne Eintrag gibt es kein Thermikurteil und keine Abflugzeit. Aufgabe, Lufträume und Landewiesen bleiben sichtbar. Die Rückblicke nutzen ohne Eintrag die eigene Rechnung und sagen das.
- Einträge liegen nur im Browser (`sfwAnb`), gelten im Umkreis von 30 km und verfallen sieben Tage nach dem Flugtag, auch in gespeicherten Plänen. Sie kommen nicht ins Flugbuch, dort steht weiter die eigene Rechnung.
- Zurück zur eigenen Rechnung: „Flugzeug und Schwellen“, Thermikprognose.

## Flugbuch
`daten/flugbuch.py` hebt Prognosen im Ordner `flugbuch/` auf, nur auf diesem Rechner und nicht im Repository. Gespeichert wird beim Öffnen einer Wettbewerbsaufgabe und mit jedem gespeicherten Plan, sofern aktuelle Wetterdaten (`--neu`) geladen sind. Einen Lauf von selbst gibt es nicht.
- Jede Prognose ist eine eigene, schreibgeschützte Datei mit Zeitstempel und Rechenversion (Prüfsumme der Rechendateien) vom Server, dazu Modellstand, Einstellungen, Kennwerte und Rohfelder des Tages (rund 80 kB, ohne Wind je Höhe). Nachträglich eintragen geht nicht.
- Für die Auswertung zählt je Aufgabe oder Platz und Tag die letzte Fassung vor der Abflugzeit.
- Ergebnisse liegen getrennt: Wertung von SoaringSpot (nur Median, Anzahl im Ziel und die eigene Zeile), IGC-Datei oder Eingabe. Jede geänderte Fassung bleibt erhalten.
- Kennwerte: Mittel entlang der Strecke von 13 bis 17 Uhr Ortszeit, Wolken nur am Platz.
- `verlauf`: je Schenkel, Modell und Stunde (9 bis 19 Uhr Ortszeit) Thermikhöhe über Grund, Steigen, Wind, Regen und Wolken tief, mittel, hoch. Der Wärmestrom (`waerme`) kommt erst mit dem nächsten Lauf dazu, vorher schrieb `raster.py` ihn nicht mit. `eigen` nennt die Modelle mit eigenem Wärmestrom, bei den übrigen ist er aus ICON übertragen.

## Eigene Flüge aus WeGlide
„Nach dem Flug“ holt den eigenen Flug eines Tages über die [offizielle Schnittstelle](https://docs.weglide.org/creators/developers.html) (`daten/weglide.py`). Erlaubt sind 60 Abrufe je Tag, die App hört bei 50 auf. Ein neuer Flugtag kostet zwei Abrufe, danach liegt die Flugspur im Ordner `weglide/` (nicht im Repository). Die originale IGC-Datei bekommt die App nicht: Der Dateiserver von WeGlide verlangt trotz Anleitung eine Browserprüfung (HTTP 403, Stand 27.12.2026). Die Spur aus `flightdata` hat etwa einen Punkt je Sekunde, Höhen alle fünf bis acht Sekunden. Gespeichert werden nur Nummer, Tag, Startplatz und Flugzeug, nichts über andere Piloten. An Wettbewerbstagen sucht die App Abflug und Ankunft in der Wertung von SoaringSpot (`igcWertung`) und wertet nur diesen Abschnitt aus, sonst steht am Schnitt „inklusive Wartezeit“. Der Schlüssel liegt im Schlüsselbund:
`security add-generic-password -U -a "$USER" -s segelflug-weglide -w` (fragt zweimal verdeckt nach dem Schlüssel)

## Wettbewerbstag und SoaringSpot

Die Abflugöffnung lässt sich von Hand ändern, denn sie wird oft erst über Funk angesagt oder falsch eingetragen. Die Suche nach einem Namen kann bei SoaringSpot über eine Minute dauern, geöffnete Wettbewerbe bleiben deshalb in der Liste.
Der Tab nutzt die [offizielle Schnittstelle](http://download.naviter.com/soaringspot/api/public-api-key.html) mit einem persönlichen Schlüssel, nur lesend. Der Schlüssel liegt im Schlüsselbund von macOS, nie im Projektordner:

`security add-generic-password -U -a "$USER" -s segelflug-soaringspot -w` (fragt zweimal verdeckt nach dem Schlüssel)

Abgefragt wird je Adresse höchstens einmal pro Minute, bei offener Seite alle fünf Minuten. Noch nicht mit einem echten Schlüssel getestet.

Getroffene Annahmen, alle leicht änderbar:
- Abflug alle 15 Minuten ab der Abflugöffnung. Zeiten bis 3 % unter dem besten Schnitt gelten als gleich gut (`GUT` in `web/wettbewerb.js`). Es zählt das vorsichtigere Modell.
- Sektorenaufgabe: Ziel sind fünf Minuten über der Mindestzeit (`PUFFER`). Verglichen werden Varianten, in denen ein Sektor tiefer, flacher oder seitlich versetzt genutzt wird. Ab 3 % Vorteil (`VORTEIL`), wenn kein Modell langsamer wird, gilt die schnellste, sonst werden alle Sektoren gleichmäßig genutzt.
- Endanflug: Polare, MacCready aus dem Steigen am Ende, Wind des langsameren Modells. „Vorsichtig“ heißt 70 % der Gleitzahl.
- Zielhöhe: Aufgabendaten vor Text. Nennt der Text mehr, gilt der größere Wert. Ohne Bezug gilt sie über Platz, ohne Angabe 200 m über Platz.
- Der Flug beginnt in der kleineren aus Arbeitshöhe und erlaubter Abflughöhe, das Steigen auf Arbeitshöhe kostet Zeit. Nennen Daten und Text verschiedene Grenzen, gilt die kleinere. Ohne Bezug gilt sie über NN, außer das läge weniger als 150 m über dem Platz, dann über Grund mit Hinweis. Der Höhenunterschied zwischen Abflug und Ziel wird nicht gutgeschrieben.
- Prognosen ab 36 Stunden Alter liefern keine Abflugzeit mehr.
- Renntage werden von Punktmitte zu Punktmitte gerechnet.
- Luftraum: Es gilt allein die OpenAir-Datei des Wettbewerbs (von SoaringSpot oder von Hand geladen), ohne die für die Aufgabe ausgenommenen Lufträume. CUB-Dateien liest die App nicht. Einträge mit unbekannter Klasse oder ohne lesbare Grenzen nennt sie einzeln, die Klassen E, F, G und W bleiben still außen vor. Fehlt eine lesbare Datei, rechnet sie mit openAIP und warnt.

## Datenschutz
IGC-Dateien und Einstellungen bleiben im Browser. Keine Flugdaten, Schlüssel oder persönlichen Angaben einchecken. Auch die Landewiesen nicht: Die Weitergabe ist nicht geklärt.

## Quellen
- Modelldaten: [Open-Meteo](https://open-meteo.com/) Open Data auf AWS (CC BY 4.0), aus DWD ICON, Météo-France AROME, ECMWF IFS und NOAA GFS, weiterverarbeitet.
- Gelände: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen). Orientierungskarte: [Natural Earth](https://www.naturalearthdata.com/) (gemeinfrei) und [GeoNames](https://www.geonames.org/) (CC BY 4.0). Flugplätze: [OurAirports](https://ourairports.com/data/).
- Lufträume: [openAIP](https://www.openaip.net/), CC BY-NC 4.0, nur nicht kommerziell. Landewiesen: [landewiesen.streckenflug.at](https://landewiesen.streckenflug.at/).
- `web/gliders.js` ist aus dem Polarenspeicher von [XCSoar](https://github.com/XCSoar/XCSoar) abgeleitet, das unter GPL-2.0-or-later steht.
- Schrift: Barlow, SIL Open Font License, siehe `web/schrift/`.
