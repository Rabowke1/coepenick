import importlib

import _fachwerk

importlib.reload(_fachwerk)
# Kaufmannshaus: dreigeschossig, gemauertes Erdgeschoss, Krüppelwalm, Zierfachwerk und Vordach – Spielart des Bürgerhauses am Markt.
_fachwerk.haus(w=7.5, d=10.0, geschosse=[3.0, 2.6, 2.4], dach=4.6, felder_x=5, felder_y=6, eg_stein=True, walm=0.3, zier=True, vordach=True, seed=31)
