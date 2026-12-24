"""Gemeinsames Raster für ganz Mitteleuropa: 0,27° x 0,40° (rund 30 km), Gelände zehnmal feiner (rund 3 km)."""
import numpy as np
LA0, DLA, NLA = 39.0, .27, 68      # 39,0 bis 57,1° N
LO0, DLO, NLO = -7.0, .40, 73      # 7,0° W bis 21,8° O
FEIN = 10                          # Geländezellen je Rasterzelle
KACHEL = 12                        # Rasterpunkte je Kachel für Strecken und Gelände
KP = 6                             # Rasterpunkte je Kachel für den Modellvergleich
lats = LA0 + DLA * np.arange(NLA)
lons = LO0 + DLO * np.arange(NLO)
