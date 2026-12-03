# Märkische Kiefer, ca. 13 m hoch: langer, leicht schiefer Stamm, flache Schirmkrone.
import random

rng = random.Random(5)
rinde = kit.mat("kiefernrinde", "#7a4a30")
nadeln = kit.mat("nadeln", "#2f5234")
nadeln_hell = kit.mat("nadeln_hell", "#42693c")

bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.34, radius2=0.14, depth=11.0,
                                location=(0.15, 0, 5.5), rotation=(0, 0.035, 0))
bpy.context.active_object.data.materials.append(rinde)

layers = [(0.3, 0.0, 9.6, 2.6, 0.38), (-0.5, 0.5, 10.8, 2.2, 0.42), (0.7, -0.4, 11.7, 1.8, 0.45),
          (0.2, 0.2, 12.7, 1.2, 0.6)]
for i, (x, y, z, r, flat) in enumerate(layers):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, z))
    blob = bpy.context.active_object
    blob.scale = (1.0, 1.0, flat)
    for v in blob.data.vertices:
        v.co *= 1.0 + rng.uniform(-0.16, 0.16)
    blob.data.materials.append(nadeln_hell if i % 2 else nadeln)
