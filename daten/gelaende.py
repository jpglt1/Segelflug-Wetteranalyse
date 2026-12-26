"""Einmalig: schreibt web/gelaende/<j>_<i>.json und daten/land.txt (Rasterpunkte mit Land im Umfeld). Aufruf: python3 daten/gelaende.py"""
import json, os
import numpy as np
from gebiet import *
from modelle import terrain, b64
WEB = os.path.join(os.path.dirname(__file__), '..', 'web', G['gelaende'])
hi, mid, lo = terrain(LA0 - DLA / 2, LA0 + DLA * (NLA - .5), LO0 - DLO / 2, LO0 + DLO * (NLO - .5), NLA * FEIN, NLO * FEIN)
os.makedirs(WEB, exist_ok=True)
K = KACHEL * FEIN
for j in range(0, NLA, KACHEL):
    for i in range(0, NLO, KACHEL):
        s = np.s_[j * FEIN:j * FEIN + K, i * FEIN:i * FEIN + K]
        json.dump(dict(ny=hi[s].shape[0], nx=hi[s].shape[1], **{k: b64(v[s], null=False) for k, v in (('hi', hi), ('mid', mid), ('lo', lo))}),
                  open(f'{WEB}/{j // KACHEL}_{i // KACHEL}.json', 'w'), separators=(',', ':'))
if not G['land']: raise SystemExit('Gelände fertig, ohne Landmaske')
c = hi.reshape(NLA, FEIN, NLO, FEIN).max((1, 3)) > 1            # Zellen mit mehr als 20 m Höhe
p = np.pad(c, 1); land = np.any([p[1 + a:1 + a + NLA, 1 + b:1 + b + NLO] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0)
open(os.path.join(os.path.dirname(__file__), 'land.txt'), 'w').write('\n'.join(''.join('#' if x else '.' for x in r) for r in land) + '\n')
print(land.sum(), 'von', land.size, 'Rasterpunkten')
