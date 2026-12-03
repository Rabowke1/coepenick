# Fischerkahn, 6 m: flacher Boden, hochgezogene Enden. Ursprung auf der Wasserlinie.
import bmesh
import bpy

holz = kit.mat("kahnholz", "#4e3a28")
innen = kit.mat("kahn_innen", "#6b5236")

# Querschnitte entlang Y: (y, halbe Breite oben, halbe Breite unten, Bodenhöhe, Bordhöhe)
spanten = [(-3.0, 0.12, 0.05, 0.42, 0.62), (-2.3, 0.5, 0.3, 0.05, 0.5), (-1.0, 0.78, 0.55, -0.18, 0.42),
           (1.0, 0.78, 0.55, -0.18, 0.42), (2.3, 0.5, 0.3, 0.05, 0.5), (3.0, 0.12, 0.05, 0.42, 0.62)]
bm = bmesh.new()
ringe = [[bm.verts.new(p) for p in ((-o, y, top), (-u, y, boden), (u, y, boden), (o, y, top))]
         for y, o, u, boden, top in spanten]
for a, b in zip(ringe, ringe[1:]):
    for i in range(3):
        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
bm.faces.new(ringe[0])
bm.faces.new(list(reversed(ringe[-1])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
mesh = bpy.data.meshes.new("rumpf")
bm.to_mesh(mesh)
bm.free()
rumpf = bpy.data.objects.new("rumpf", mesh)
bpy.context.scene.collection.objects.link(rumpf)
rumpf.data.materials.append(holz)

kit.box("boden", (1.2, 4.2, 0.05), (0, 0, 0.05), innen)
for y in (-1.3, 0.2, 1.5):
    kit.box(f"bank_{y}", (1.45, 0.3, 0.06), (0, y, 0.36), innen)
kit.box("stake", (0.06, 4.6, 0.06), (0.45, 0.3, 0.5), innen, rot=(0.06, 0, 0.05))
