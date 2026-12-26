"""Gemeinsames Raster (rund 30 km), Gelände zehnmal feiner (rund 3 km). Das Gebiet wählt die Umgebungsvariable SEGEL_GEBIET."""
import os
import numpy as np
GEBIET = os.environ.get('SEGEL_GEBIET', 'europa')
GEBIETE = {
 'europa':  dict(la=(39.0, .27, 68), lo=(-7.0, .40, 73), land='land.txt', orte='plaetze.json', gelaende='gelaende', icon=('icon_eu', 'icon', 'icon_d2'), rest=('arome', 'ecmwf', 'gfs'), tope=20),      # 39,0 bis 57,1° N, 7,0° W bis 21,8° O
 # Nur weltweite Modelle. Sehr hohe Basis: Thermikobergrenze in 30-m-Schritten bis 7.620 m, siehe auch modelle.HOCH
 'namibia': dict(la=(-28.5, .27, 36), lo=(13.0, .30, 36), land=None, orte='plaetze-namibia.json', gelaende='gelaende-namibia', icon=('icon',), rest=('ecmwf', 'gfs'), tope=30),                             # 28,5 bis 19,1° S, 13,0 bis 23,5° O
}
G = GEBIETE[GEBIET]
LA0, DLA, NLA = G['la']
LO0, DLO, NLO = G['lo']
FEIN = 10                          # Geländezellen je Rasterzelle
KACHEL = 12                        # Rasterpunkte je Kachel für Strecken und Gelände
KP = 6                             # Rasterpunkte je Kachel für den Modellvergleich
lats = LA0 + DLA * np.arange(NLA)
lons = LO0 + DLO * np.arange(NLO)
