"""blender -b --factory-startup --python-exit-code 1 -P tools/export-furniture.py -- NEW_DIRECTORY"""
import bpy
import sys
import json
import runpy
from pathlib import Path

root=Path(__file__).resolve().parents[1]
output=Path(sys.argv[sys.argv.index('--')+1]).resolve()
output.mkdir(exist_ok=False)
build=runpy.run_path(str(root/'sdk/interiors.py'))['interiors']
recipe=json.loads((root/'examples/views/lounge.json').read_text(encoding='utf8'))
models={}


def item(name,data):
    obj=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def material(name,color,rough,metal,texture):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    return m


def mesh(name,verts,faces,m):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(m)
    return item(name,data)


for name in sorted({a['id'] for a in recipe['assets']}):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    job={'style':'clay','assets':[{'id':name,'at':[0,0,0],'rotation':0}]}
    build(job,item,material,mesh)
    bpy.context.view_layer.update()
    # Flatten the scene to one static mesh while retaining material slots.
    bpy.ops.object.select_all(action='DESELECT')
    for o in list(bpy.context.scene.objects):
        if o.type=='MESH':
            o.select_set(True)
            bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    path=output/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_format='GLB',export_animations=False)
    models['AB_'+name]=path.name
(output/'library.json').write_text(json.dumps({'models':models},indent=2),encoding='utf8')
recipe['assets']=[{**{k:v for k,v in a.items() if k!='color'},'id':'AB_'+a['id']} for a in recipe['assets']]
(output/'layout.json').write_text(json.dumps(recipe,indent=2),encoding='utf8')
