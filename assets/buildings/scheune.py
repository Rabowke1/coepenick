import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Scheune: verbrettert, großes Tor, Strohdach.
_fachwerk.haus(w=7.0, d=10.0, geschosse=[3.4], dach=4.2, felder_x=4, felder_y=5, stroh=True, bretter=True, tor=True, schornstein=False, seed=2)
