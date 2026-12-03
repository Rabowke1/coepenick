# Tischlerei, Stufe I: Wohnhaus mit offenem Werkstattschauer an der rechten Seite.
# Erkennbar an Hobelbank, Bretter- und Stammholzstapel, fertigen Möbeln vor
# der Tür und dem Zunftschild mit dem Hobel. Schauseite nach -Y.
# Das Grundstück des Hauses misst etwa 12,6 x 13 m; der Ursprung liegt in seiner Mitte.
import importlib

import _tischlerei

importlib.reload(_tischlerei)
_tischlerei.bauen(meister=False)
