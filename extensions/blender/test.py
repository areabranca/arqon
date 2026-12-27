"""Run after installing the ZIP, using a temporary Blender profile."""

import bpy
import bmesh
import math
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[2]
demo = root / "extensions/blender/demo.arq"
scene = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
scene.unit_settings.system = "METRIC"


def imp(path):
    assert bpy.ops.import_scene.arqon(filepath=str(path)) == {"FINISHED"}
    key = bpy.context.active_object["arqon_project"]
    return {
        o["arq_id"]: o
        for o in bpy.context.scene.objects
        if o.get("arqon_project") == key and o["arq_floor"] == "Ground"
    }


def reject(op, path):
    try:
        assert op(filepath=str(path)) == {"CANCELLED"}
    except RuntimeError as err:
        assert "Error" in str(err), str(err)


def volume(obj):
    m = bmesh.new()
    m.from_mesh(obj.data)
    assert all(e.is_manifold for e in m.edges)
    v = m.calc_volume(signed=True)
    m.free()
    return v


rows = imp(demo)
assert len(scene.objects) == 13
assert len(rows) == 12
assert len({x["arq_externalId"] for x in scene.objects}) == 13
assert math.isclose(volume(rows["Front"]), (8 * 3 - 2.2 - 4 * 1.7) * 0.2, abs_tol=1e-5)
assert math.isclose(volume(rows["East"]), (4.8 * 3 - 3 * 1.7) * 0.2, abs_tol=1e-5)
assert len(bpy.data.materials) >= 8 and all(
    o.active_material.use_nodes for o in scene.objects
)
assert scene.render.engine.startswith("BLENDER_EEVEE")
assert "Structure" in rows["C1"].users_collection[0].name
with tempfile.TemporaryDirectory() as d:
    path = Path(d)
    source = path / "test.arq"
    blend = path / "test.blend"
    exp = bpy.ops.export_scene.arqon
    assert exp(filepath=str(source)) == {"FINISHED"}
    original = source.read_bytes()
    assert bpy.ops.export_scene.arqon_json(filepath=str(path / "snapshot.json")) == {
        "FINISHED"
    }
    assert len(imp(path / "snapshot.json")) == 12
    reject(exp, source)
    assert original == source.read_bytes()
    assert bpy.ops.wm.save_as_mainfile(filepath=str(blend)) == {"FINISHED"}
    bpy.ops.wm.open_mainfile(filepath=str(blend))
    assert exp(filepath=str(path / "again.arq")) == {"FINISHED"}
    assert original == (path / "again.arq").read_bytes()
    rows = imp(source)
    terrace = rows["Terrace"]
    terrace.location.x += 0.1
    assert exp(filepath=str(path / "moved.arq")) == {"FINISHED"}
    assert "deck Terrace { at (100 mm," in (path / "moved.arq").read_text()
    terrace.rotation_euler.z = 0.1
    reject(exp, path / "rotated.arq")
    terrace.rotation_euler.z = 0
    rows["Entry"].location.x += 0.2
    reject(exp, path / "door.arq")
    rows["Entry"].location.x -= 0.2
    terrace.data.vertices[0].co.x += 0.1
    reject(exp, path / "edited.arq")
    assert not any(
        (path / name).exists() for name in ["door.arq", "rotated.arq", "edited.arq"]
    )
    (path / "bad.arq").write_text("building Bad {")
    count = len(bpy.context.scene.objects)
    reject(bpy.ops.import_scene.arqon, path / "bad.arq")
    assert len(bpy.context.scene.objects) == count
    bpy.context.scene.unit_settings.scale_length = 0.01
    rows = imp(root / "packages/bridge/demo.json")
    assert len(rows) == 8 and math.isclose(
        rows["South"].dimensions.x, 600, abs_tol=1e-3
    )
    assert exp(filepath=str(path / "units.arq")) == {"FINISHED"}
    imp(root / "examples/courtyard.arq")
    reject(exp, path / "invalid-joins.arq")
print("BLENDER_TESTS_OK")
