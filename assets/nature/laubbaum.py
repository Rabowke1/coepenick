# Laubbaum (Linde/Eiche), ca. 9 m hoch. Krone aus verformten Ikosphären.
import math
import random

rng = random.Random(11)
rinde = kit.mat("rinde", "#4b3a2b")
laub = kit.mat("laub", "#4c7436")
laub_hell = kit.mat("laub_hell", "#6b9145")

bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.42, radius2=0.2, depth=4.6, location=(0, 0, 2.3))
bpy.context.active_object.data.materials.append(rinde)
for angle, tilt in ((0.4, 0.9), (2.6, 0.8), (4.5, 1.0)):
    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.16, radius2=0.07, depth=2.4,
                                    location=(math.cos(angle) * 0.8, math.sin(angle) * 0.8, 4.4),
                                    rotation=(0, tilt, angle))
    bpy.context.active_object.data.materials.append(rinde)

blobs = [(0, 0, 6.6, 2.5), (1.6, 0.4, 5.6, 1.8), (-1.5, 0.7, 5.8, 1.9), (0.2, -1.6, 5.7, 1.8),
         (-0.4, 1.6, 6.0, 1.7), (0.7, 0.3, 8.0, 1.6), (-0.9, -0.7, 7.6, 1.5)]
for i, (x, y, z, r) in enumerate(blobs):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, z))
    blob = bpy.context.active_object
    blob.scale = (1.0, 1.0, 0.82)
    for v in blob.data.vertices:
        v.co *= 1.0 + rng.uniform(-0.14, 0.14)
    blob.data.materials.append(laub_hell if i >= 5 else laub)
