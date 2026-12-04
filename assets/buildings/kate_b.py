import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Kate mit Krüppelwalm aus Stroh und Fensterläden, wie sie im märkischen Kietz stand.
_fachwerk.haus(w=5.5, d=7.0, geschosse=[2.4], dach=3.6, felder_x=3, felder_y=4, stroh=True, walm=0.38, laeden=True, seed=41)
