import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Giebelhaus: Spielart des Fachwerkhauses mit Krüppelwalm, Andreaskreuzen und Fensterläden.
_fachwerk.haus(w=6.0, d=8.0, geschosse=[2.6, 2.4], dach=3.5, felder_x=4, felder_y=5, walm=0.32, zier=True, laeden=True, seed=21)
