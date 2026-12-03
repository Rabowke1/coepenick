import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Traufständiges Haus: First parallel zur Straße, Eingang an der Längsseite.
_fachwerk.haus(w=6.5, d=10.0, geschosse=[2.6, 2.4], dach=3.2, eingang="traufe", felder_x=4, felder_y=6, seed=9)
