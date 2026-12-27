"""Arqon project exchange for Blender. No network access or model-supplied code."""

import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import uuid

import bpy
from bpy.props import StringProperty
from bpy_extras.io_utils import ImportHelper, ExportHelper
from mathutils import Vector
from .geometry import shape, joinery

HERE = Path(__file__).resolve().parent
COLORS = {
    "frame": (0.034, 0.058, 0.057),
    "wall": (0.79, 0.75, 0.65),
    "slab": (0.42, 0.46, 0.45),
    "room": (0.68, 0.59, 0.44),
    "door": (0.43, 0.17, 0.06),
    "window": (0.25, 0.60, 0.70),
    "column": (0.09, 0.17, 0.18),
    "beam": (0.10, 0.19, 0.20),
    "deck": (0.48, 0.25, 0.12),
}


class Preferences(bpy.types.AddonPreferences):
    bl_idname = __package__
    node: StringProperty(name="Node.js executable", subtype="FILE_PATH", default="")

    def draw(self, context):
        self.layout.prop(self, "node")
        self.layout.label(text="Use Node.js 22.12+ or leave blank for system PATH")


def convert(context, mode, data):
    if len(data) > 4194304:
        raise ValueError("File exceeds 4 MiB")
    entry = context.preferences.addons.get(__package__)
    path = entry.preferences.node if entry else ""
    if not path:
        trusted = [d for d in os.get_exec_path() if Path(d).is_absolute()]
        path = shutil.which("node", path=os.pathsep.join(trusted))
    if not path or not Path(path).is_absolute() or not Path(path).is_file():
        raise ValueError(
            "Set the absolute Node.js executable path in Arqon preferences"
        )
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith("NODE_")}
    p = subprocess.run(
        [path, str(HERE / "convert.mjs"), mode],
        cwd=HERE,
        input=data,
        capture_output=True,
        timeout=40,
        env=env,
        shell=False,
    )
    if p.returncode:
        raise ValueError(p.stderr.decode("utf8", errors="replace")[:600])
    return json.loads(p.stdout)


def material(kind):
    mat = bpy.data.materials.new("Arqon · " + kind)
    mat.diffuse_color = (*COLORS[kind], 1)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = 0.5
    if kind == "window":
        shader.inputs["Roughness"].default_value = 0.10
        shader.inputs["Transmission Weight"].default_value = 0.85
        shader.inputs["Alpha"].default_value = 0.45
        mat.diffuse_color[3] = 0.45
    return mat


def digest(mesh):
    values = (
        [tuple(v.co) for v in mesh.vertices],
        [tuple(p.vertices) for p in mesh.polygons],
        [tuple(e.vertices) for e in mesh.edges],
    )
    return hashlib.sha256(repr(values).encode()).hexdigest()


def collection(name, parent=None):
    child = bpy.data.collections.new(name)
    if parent:
        parent.children.link(child)
    return child


def load(context, data):
    s = data["snapshot"]
    scale = context.scene.unit_settings.scale_length * 1000
    cuts = {}
    for e in s["elements"]:
        if "host" in e:
            cuts.setdefault((e["floor"], e["host"]), []).append(e)
    root = collection("Arqon · " + s["building"])
    root["arqon_project"] = uuid.uuid4().hex
    root["building"] = s["building"]
    root["arq_expected"] = len(s["elements"])
    folders, mats, objects, meshes = {}, {}, [], []
    try:
        for e in s["elements"]:
            floor, kind, key = e["floor"], e["kind"], e["id"]
            group = (
                "Structure" if kind in ("column", "beam", "deck") else "Architecture"
            )
            if floor not in folders:
                folders[floor] = collection(floor, root)
            if (floor, group) not in folders:
                folders[floor, group] = collection(
                    floor + " · " + group, folders[floor]
                )
            holes = cuts.get((floor, key), [])
            slots = []
            if kind in ("door", "window"):
                points, faces, slots = joinery(e)
            else:
                points, faces = shape(e, holes)
            origin = [(a + b) / 2 for a, b in zip(e["min"], e["max"])]
            mesh = bpy.data.meshes.new(key)
            meshes.append(mesh)
            mesh.from_pydata(
                [tuple((p[i] - origin[i]) / scale for i in range(3)) for p in points],
                [],
                faces,
            )
            mesh.update()
            obj = bpy.data.objects.new(key, mesh)
            objects.append(obj)
            folders[floor, group].objects.link(obj)
            obj.location = [a / scale for a in origin]
            if kind not in mats:
                mats[kind] = material(kind)
            mesh.materials.append(mats[kind])
            if slots:
                if "frame" not in mats:
                    mats["frame"] = material("frame")
                mesh.materials.append(mats["frame"])
                for polygon, slot in zip(mesh.polygons, slots):
                    polygon.material_index = slot
            obj["arqon_project"] = root["arqon_project"]
            for attr in (
                "id",
                "kind",
                "externalId",
                "floor",
                "elevation",
                "floorHeight",
                "host",
            ):
                if attr in e:
                    obj["arq_" + attr] = e[attr]
            obj["arq_hash"] = digest(mesh)
            obj["arq_bounds"] = [
                (p[i] - origin[i]) / scale
                for p in (e["min"], e["max"])
                for i in range(3)
            ]
            obj["arq_cuts"] = json.dumps(
                {
                    o["id"]: [
                        (p[i] - origin[i]) / scale
                        for p in (o["min"], o["max"])
                        for i in range(3)
                    ]
                    for o in holes
                }
            )
        context.scene.collection.children.link(root)
        context.view_layer.update()
    except Exception:
        for obj in objects:
            bpy.data.objects.remove(obj, do_unlink=True)
        for mesh in meshes:
            bpy.data.meshes.remove(mesh)
        for mat in mats.values():
            bpy.data.materials.remove(mat)
        for folder in reversed(list(folders.values())):
            bpy.data.collections.remove(folder)
        bpy.data.collections.remove(root)
        raise
    for old in context.selected_objects:
        old.select_set(False)
    objects[0].select_set(True)
    context.view_layer.objects.active = objects[0]
    return root


def bounds(obj, coords, scale):
    m = obj.matrix_world
    for axis in range(3):
        indices = [i for i in range(3) if abs(m[i][axis]) > 1e-6]
        if len(indices) != 1 or (axis == 2) != (indices[0] == 2):
            raise ValueError("Use orthogonal transforms preserving Z: " + obj.name)
    a, b = [m @ Vector(coords[i : i + 3]) for i in (0, 3)]

    def mm(n):
        if not math.isfinite(n) or abs(n - round(n)) > 0.01:
            raise ValueError("Expected whole millimetres: " + obj.name)
        return round(n)

    return [[mm(fn(x, y) * scale) for x, y in zip(a, b)] for fn in (min, max)]


def export_project(context):
    context.view_layer.update()
    active = context.active_object
    project = active.get("arqon_project") if active else None
    if context.mode != "OBJECT":
        raise ValueError("Switch to Object Mode before exporting")
    roots = [
        c
        for c in context.scene.collection.children
        if project and c.get("arqon_project") == project
    ]
    if len(roots) != 1:
        raise ValueError("Select an imported Arqon object in its original project")
    scale = context.scene.unit_settings.scale_length * 1000
    rows, holes, openings = [], {}, {}
    for obj in roots[0].all_objects:
        if (
            obj.get("arqon_project") != project
            or obj.type != "MESH"
            or obj.modifiers
            or obj.data.shape_keys
            or digest(obj.data) != obj.get("arq_hash")
        ):
            raise ValueError("Unsupported object, modifier or edited mesh: " + obj.name)
        e = {
            k: obj["arq_" + k]
            for k in ("id", "kind", "floor", "externalId", "elevation", "floorHeight")
        }
        e["min"], e["max"] = bounds(obj, obj["arq_bounds"], scale)
        if "arq_host" in obj:
            e["host"] = obj["arq_host"]
            openings[e["floor"], e["host"], e["id"]] = [e["min"], e["max"]]
        for ident, box in json.loads(obj["arq_cuts"]).items():
            holes[e["floor"], e["id"], ident] = bounds(obj, box, scale)
        rows.append(e)
    if len(rows) != roots[0].get("arq_expected"):
        raise ValueError("Restore missing objects or remove duplicates before export")
    if openings != holes:
        raise ValueError("Move openings together with their wall to preserve cuts")
    snapshot = dict(
        application="Blender",
        building=roots[0]["building"],
        unit="mm",
        version=1,
        elements=rows,
    )
    return convert(context, "json", json.dumps(snapshot).encode())


class ImportProject(bpy.types.Operator, ImportHelper):
    bl_idname = "import_scene.arqon"
    bl_label = "Import Arqon"
    bl_options = {"UNDO"}
    filter_glob: StringProperty(default="*.arq;*.json", options={"HIDDEN"})

    def execute(self, context):
        try:
            path = Path(self.filepath)
            with path.open("rb") as f:
                data = convert(
                    context,
                    "arq" if path.suffix.lower() == ".arq" else "json",
                    f.read(4194305),
                )
            load(context, data)
            for warning in data["warnings"]:
                self.report({"WARNING"}, warning)
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class ExportProject(bpy.types.Operator, ExportHelper):
    bl_idname = "export_scene.arqon"
    bl_label = "Export Arqon project"
    filename_ext = ".arq"
    filter_glob: StringProperty(default="*.arq", options={"HIDDEN"})

    def execute(self, context):
        try:
            result = export_project(context)
            with open(self.filepath, "x", encoding="utf8") as output:
                output.write(result["source"])
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class ExportSnapshot(bpy.types.Operator, ExportHelper):
    bl_idname = "export_scene.arqon_json"
    bl_label = "Export Arqon Bridge"
    filename_ext = ".json"
    filter_glob: StringProperty(default="*.json", options={"HIDDEN"})

    def execute(self, context):
        try:
            result = export_project(context)
            with open(self.filepath, "x", encoding="utf8") as output:
                json.dump(result["snapshot"], output, indent=2)
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class Inspector(bpy.types.Panel):
    bl_label = "Arqon BIM"
    bl_idname = "ARQON_PT_info"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Arqon"

    def draw(self, context):
        box = self.layout
        box.operator(ImportProject.bl_idname, icon="IMPORT")
        obj = context.active_object
        if obj and obj.get("arqon_project"):
            for key in ("id", "floor", "kind", "host", "externalId"):
                if "arq_" + key in obj:
                    box.label(text=key + " · " + str(obj["arq_" + key]))
            box.operator(ExportProject.bl_idname, icon="EXPORT")
            box.operator(ExportSnapshot.bl_idname, icon="EXPORT")


def menu_import(self, context):
    self.layout.operator(ImportProject.bl_idname, text="Arqon (.arq, .json)")


def menu_export(self, context):
    self.layout.operator(ExportProject.bl_idname, text="Arqon (.arq)")
    self.layout.operator(ExportSnapshot.bl_idname, text="Arqon Bridge (.json)")


classes = (Preferences, ImportProject, ExportProject, ExportSnapshot, Inspector)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)
    bpy.types.TOPBAR_MT_file_import.append(menu_import)
    bpy.types.TOPBAR_MT_file_export.append(menu_export)


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu_export)
    bpy.types.TOPBAR_MT_file_import.remove(menu_import)
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)
