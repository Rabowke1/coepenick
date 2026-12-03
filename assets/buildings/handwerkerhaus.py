import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Handwerkerhaus: schmal, zwei Geschosse, traufständig mit Strohdach.
_fachwerk.haus(w=5.5, d=8.0, geschosse=[2.5, 2.2], dach=3.0, eingang="traufe", felder_x=3, felder_y=5, stroh=True, seed=14)
