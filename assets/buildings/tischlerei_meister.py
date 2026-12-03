# Tischlerei, Stufe III (Meisterschreinerei): gemauertes Erdgeschoss, drei
# vorkragende Geschosse, Erker, Laternen und eine überdachte Auslage mit
# Meisterstücken. Gleicher Ursprung wie tischlerei.py, ersetzt dieses Modell.
import importlib

import _tischlerei

importlib.reload(_tischlerei)
_tischlerei.bauen(meister=True)
