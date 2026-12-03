# Busch / Heckenstück, ca. 1,6 m hoch.
import random

import bpy

rng = random.Random(21)
laub = kit.mat("laub", "#4c7436")
laub_hell = kit.mat("laub_hell", "#6b9145")
for i, (x, y, z, r) in enumerate(((0, 0, 0.75, 0.95), (0.7, 0.2, 0.6, 0.7), (-0.65, -0.15, 0.62, 0.72), (0.1, 0.5, 1.15, 0.6))):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=(x, y, z))
    blob = bpy.context.active_object
    blob.scale = (1.0, 1.0, 0.85)
    for v in blob.data.vertices:
        v.co *= 1.0 + rng.uniform(-0.15, 0.15)
    blob.data.materials.append(laub_hell if i == 3 else laub)
