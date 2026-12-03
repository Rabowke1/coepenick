import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Kate: eingeschossig mit Strohdach, für Stadtrand und Kietz.
_fachwerk.haus(w=5.5, d=7.0, geschosse=[2.4], dach=3.6, felder_x=3, felder_y=4, stroh=True, seed=3)
