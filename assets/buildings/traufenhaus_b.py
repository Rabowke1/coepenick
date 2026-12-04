import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Traufenhaus mit Krüppelwalm, Fensterläden und Zierfachwerk an der Straßenseite.
_fachwerk.haus(w=6.5, d=10.0, geschosse=[2.6, 2.4], dach=3.2, eingang="traufe", felder_x=4, felder_y=6, walm=0.3, zier=True, laeden=True, seed=37)
