import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Scheune mit Krüppelwalm aus Stroh.
_fachwerk.haus(w=7.0, d=10.0, geschosse=[3.4], dach=4.2, felder_x=4, felder_y=5, stroh=True, bretter=True, tor=True, schornstein=False, walm=0.35, seed=47)
