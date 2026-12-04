"""Baukasten für Coepenick-Assets (Blender-Python).

Konventionen: 1 Einheit = 1 Meter, Z zeigt nach oben, Ursprung liegt mittig
auf Bodenhöhe, die Vorderseite eines Gebäudes zeigt nach -Y.
Stil: Low-Poly, flache Materialfarben. Texturen legt erst das Spiel über den
Materialnamen auf; die UV-Koordinaten dafür entstehen beim Zusammenfügen
(`join_all`) als Weltmaß-Projektion, siehe `uv_weltmass`.
"""

from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Vector

UV_KACHEL = "UVMap"        # Kanal 0: Kacheltexturen, 1 UV-Einheit = 1 Meter
UV_VERDECKUNG = "verdeckung"  # Kanal 1: überlappungsfrei in 0..1, für eingebackene Verdeckung


# ---------------------------------------------------------------- Szene

def reset_scene() -> None:
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)


def meshes() -> list:
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def select_meshes() -> None:
    bpy.ops.object.select_all(action="DESELECT")
    objs = meshes()
    for obj in objs:
        obj.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def join_all(name: str, verdeckung: bool = True) -> None:
    """Verschmilzt alle Meshes zu einem Objekt (ein Draw-Call je Material).

    Vorher bekommt jedes Teil UVs im Weltmaß; `verdeckung` legt danach den
    zweiten, überlappungsfreien UV-Kanal an.
    """
    objs = meshes()
    if not objs:
        return
    bpy.context.view_layer.update()  # Matrizen frisch erzeugter Objekte sind sonst veraltet
    for obj in objs:
        uv_weltmass(obj)
    select_meshes()
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = obj.data.name = name
    if verdeckung:
        uv_verdeckung(obj)


# ------------------------------------------------------------------ UVs

def uv_weltmass(obj) -> None:
    """UVs als Weltmaß-Projektion je Fläche: 1 Meter = 1 UV-Einheit.

    Gerechnet wird im gedrehten Rahmen des Objekts (ohne dessen Maßstab), bei
    ungedrehten Teilen also in Weltkoordinaten – Wand, Giebel und Geschosse
    eines Hauses schließen damit ohne Versatz aneinander an.

    - senkrechte und geneigte Flächen: u waagerecht entlang der Fläche, v in
      der Fläche nach oben. Auf Dächern läuft v die Neigung hinauf (wahre
      Länge), Ziegelreihen liegen also quer zur Neigung.
    - waagerechte Flächen: u = x, v = y.
    - Stäbe (`kit.box` mit einer Kante von mindestens vierfacher Länge der
      nächsten): u entlang des Stabs, damit die Holzmaserung längs läuft.
      `kit.beam` liegt immer entlang seiner eigenen x-Achse und erfüllt das
      auch ohne diese Regel.
    """
    mesh = obj.data
    world = obj.matrix_world
    frame = world.to_quaternion().to_matrix().transposed()  # Welt → gedrehter Objektrahmen
    normal_matrix = frame @ world.to_3x3().inverted_safe().transposed()
    points = [frame @ (world @ v.co) for v in mesh.vertices]

    stab = None
    if obj.get("kit_box") and points:
        dims = [max(p[i] for p in points) - min(p[i] for p in points) for i in range(3)]
        order = sorted(range(3), key=lambda i: dims[i], reverse=True)
        if dims[order[0]] >= 4 * dims[order[1]]:
            stab = Vector([1.0 if i == order[0] else 0.0 for i in range(3)])

    layer = mesh.uv_layers.get(UV_KACHEL) or mesh.uv_layers.new(name=UV_KACHEL)
    up = Vector((0.0, 0.0, 1.0))
    for poly in mesh.polygons:
        n = (normal_matrix @ poly.normal).normalized()
        if stab is not None and abs(n.dot(stab)) < 0.9:
            t = stab
            b = n.cross(t).normalized()
        elif abs(n.z) > 0.999:
            t, b = Vector((1.0, 0.0, 0.0)), Vector((0.0, 1.0, 0.0))
        else:
            t = up.cross(n).normalized()
            b = n.cross(t)
        for index in poly.loop_indices:
            p = points[mesh.loops[index].vertex_index]
            layer.data[index].uv = (p.dot(t), p.dot(b))


def uv_verdeckung(obj) -> None:
    """Zweiter UV-Kanal: alle Flächen überlappungsfrei in 0..1 (für eingebackene Verdeckung)."""
    mesh = obj.data
    kachel = mesh.uv_layers[UV_KACHEL]
    layer = mesh.uv_layers.get(UV_VERDECKUNG) or mesh.uv_layers.new(name=UV_VERDECKUNG)
    mesh.uv_layers.active = layer
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    try:
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004,
                                 area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")
    mesh.uv_layers.active = kachel
    kachel.active_render = True


def scene_stats(detail: bool = False) -> dict:
    objs = meshes()
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    stats = {
        "objects": len(objs),
        "triangles": tris,
        "materials": sorted({s.material.name for o in objs for s in o.material_slots if s.material}),
    }
    if detail:
        stats["names"] = [o.name for o in objs]
    return stats


# ------------------------------------------------------------ Material

def mat(name: str, hex_color: str, roughness: float = 0.9):
    """Material mit flacher Grundfarbe; pro Name nur einmal angelegt."""
    material = bpy.data.materials.get(name)
    if material:
        return material
    material = bpy.data.materials.new(name)
    h = hex_color.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*linear, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return material


# ----------------------------------------------------------- Geometrie

def box(name: str, size, loc, material, rot=(0.0, 0.0, 0.0)):
    """Quader mit Kantenlängen `size`, Mittelpunkt `loc`, Euler-Rotation `rot`."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj["kit_box"] = True  # für die Stabregel in uv_weltmass
    obj.data.materials.append(material)
    return obj


def extrude_profile(name: str, profile, y0: float, y1: float, material):
    """Extrudiert ein Polygon in der XZ-Ebene (Liste von (x, z)) entlang Y."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in profile]
    back = [bm.verts.new((x, y1, z)) for x, z in profile]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def gable_roof(name: str, width: float, depth: float, z: float, height: float,
               material, overhang: float = 0.4, thickness: float = 0.22):
    """Satteldach, First entlang Y. Unterkante liegt bei x=±width/2 auf Höhe z."""
    slope = height / (width / 2)
    eave_x = width / 2 + overhang
    eave_z = z - slope * overhang
    ridge_z = z + height
    parts = []
    for side in (-1, 1):
        profile = [
            (side * eave_x, eave_z),
            (0.0, ridge_z),
            (0.0, ridge_z + thickness),
            (side * eave_x, eave_z + thickness),
        ]
        parts.append(extrude_profile(f"{name}_{side}", profile,
                                     -depth / 2 - overhang, depth / 2 + overhang, material))
    return parts


def beam(name: str, wall: str, plane: float, u0: float, z0: float, u1: float, z1: float,
         material, width: float = 0.18, proud: float = 0.04):
    """Balken auf einer Wandfläche von (u0, z0) nach (u1, z1).

    wall: 'front'/'back' (Wand bei y=plane, u läuft entlang X) oder
          'left'/'right' (Wand bei x=plane, u läuft entlang Y).
    """
    length = math.hypot(u1 - u0, z1 - z0)
    angle = math.atan2(z1 - z0, u1 - u0)
    um, zm = (u0 + u1) / 2, (z0 + z1) / 2
    depth = proud * 2
    if wall in ("front", "back"):
        return box(name, (length, depth, width), (um, plane, zm), material, rot=(0, -angle, 0))
    return box(name, (depth, length, width), (plane, um, zm), material, rot=(angle, 0, 0))


# ------------------------------------------------------------- Vorschau

def render_preview(filepath: str, width: int = 640, height: int = 480, samples: int = 24) -> None:
    """Cycles-CPU-Rendering mit automatisch platzierter Kamera und Sonne."""
    scene = bpy.context.scene
    corners = [o.matrix_world @ Vector(c) for o in meshes() for c in o.bound_box]
    if not corners:
        raise RuntimeError("Szene ist leer")
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    center, radius = (lo + hi) / 2, (hi - lo).length / 2

    cam = bpy.data.objects.new("PreviewCam", bpy.data.cameras.new("PreviewCam"))
    sun = bpy.data.objects.new("PreviewSun", bpy.data.lights.new("PreviewSun", "SUN"))
    ground = None
    try:
        scene.collection.objects.link(cam)
        scene.collection.objects.link(sun)
        direction = Vector((0.75, -1.0, 0.55)).normalized()
        cam.location = center + direction * radius * 3.4
        cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.clip_end = radius * 20
        sun.data.energy = 4.0
        sun.data.angle = math.radians(3)
        sun.rotation_euler = (math.radians(50), 0, math.radians(-35))

        bpy.ops.mesh.primitive_plane_add(size=radius * 12, location=(center.x, center.y, lo.z - 0.001))
        ground = bpy.context.active_object
        ground.data.materials.append(mat("_preview_ground", "#7d8c5c"))

        world = scene.world or bpy.data.worlds.new("World")
        scene.world = world
        world.use_nodes = True
        bg = world.node_tree.nodes["Background"]
        bg.inputs["Color"].default_value = (0.55, 0.70, 0.90, 1)
        bg.inputs["Strength"].default_value = 0.9

        scene.camera = cam
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
        scene.cycles.use_denoising = False
        scene.render.resolution_x, scene.render.resolution_y = width, height
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = "PNG"
        scene.render.filepath = filepath
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in (cam, sun, ground):
            if obj is not None:
                bpy.data.objects.remove(obj, do_unlink=True)
        stale = bpy.data.materials.get("_preview_ground")
        if stale:
            bpy.data.materials.remove(stale)
