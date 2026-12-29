"""Blender 4.3 Cycles. The input is triangle data and scalar settings only."""
import bpy, math, sys, json, random
from mathutils import Vector
from math import sin, cos, pi
src, dest = sys.argv[sys.argv.index('--')+1:]
with open(src, encoding='utf8') as fp:
    job = json.load(fp)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=job['samples']
import _cycles
sc.cycles.use_denoising=bool(getattr(_cycles,'with_openimagedenoise',False))
sc.cycles.max_bounces=6
sc.render.resolution_x=1024
sc.render.resolution_y=768
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.render.filepath=dest
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.45
clay=job['style']=='clay'
rng=random.Random(479)
rand=rng.uniform
def item(name,data):
    obj=bpy.data.objects.new(name,data)
    sc.collection.objects.link(obj)
    return obj

def mat(name,color,rough=.75,metal=0,texture='plain'):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nodes,link=m.node_tree.nodes,m.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    if texture=='glass':
        shader.inputs['Transmission Weight'].default_value=.94
        shader.inputs['IOR'].default_value=1.48
        # Approximate sunlight transmitted by clear glazing without caustic sampling.
        mix=nodes.new('ShaderNodeMixShader')
        clear=nodes.new('ShaderNodeBsdfTransparent')
        clear.inputs[0].default_value=(.82,.85,.85,1)
        link(nodes.new('ShaderNodeLightPath').outputs['Is Shadow Ray'],mix.inputs[0])
        link(shader.outputs[0],mix.inputs[1])
        link(clear.outputs[0],mix.inputs[2])
        link(mix.outputs[0],nodes.get('Material Output').inputs[0])
    elif texture!='plain':
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value={'grass':.65,'stone':6,'wood':4,'tile':1}.get(texture,35)
        noise.inputs['Detail'].default_value=5
        uv=nodes.new('ShaderNodeTexCoord')
        mapping=nodes.new('ShaderNodeMapping')
        if texture=='wood':mapping.inputs['Scale'].default_value=(12,12,1)
        link(uv.outputs['Object'],mapping.inputs[0])
        link(mapping.outputs[0],noise.inputs[0])
        ramp=nodes.new('ShaderNodeValToRGB')
        low,high=ramp.color_ramp.elements
        low.position=.26
        high.position=.73
        low.color=(*[c*(.28 if texture=='grass' else .7) for c in color],1)
        high.color=(*color,1)
        link(noise.outputs[0],ramp.inputs[0])
        link(ramp.outputs[0],shader.inputs['Base Color'])
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.07 if texture=='grass' else .002
        link(noise.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],shader.inputs['Normal'])
    return m

def mesh(name,verts,faces,material):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(material)
    return item(name,data)

# Context is always separate from compiled geometry.
for group in job['groups']:
    n=group['color']
    rgb=[((n>>s&255)/255)**2.2 for s in (16,8,0)]
    surface=mat('Clay',(.76,.73,.68)) if clay else mat('Project',rgb,group['rough'],group['metal'],group['texture'])
    mesh('Arqon',group['vertices'],group['faces'],surface)
camera=item('Camera',bpy.data.cameras.new('View'))
sc.camera=camera
cam=job['camera']
camera.location=cam['eye']
camera.rotation_euler=(Vector(cam['target'])-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=cam['lens']
camera.data.clip_start=.025
camera.data.clip_end=5000
if cam.get('ortho'):
    camera.data.type='ORTHO'
    camera.data.ortho_scale=cam['ortho']
world=bpy.data.worlds.new('Atmosphere')
world.use_nodes=True
sc.world=world
bg=world.node_tree.nodes.get('Background')
direction=Vector(job['sun']).normalized()
if job['sky']:
    sky=world.node_tree.nodes.new('ShaderNodeTexSky')
    sky.sky_type='NISHITA'
    sky.sun_disc=False
    sky.sun_elevation=math.asin(direction.z)
    sky.sun_rotation=math.atan2(direction.x,direction.y)
    sky.air_density=1.3
    sky.dust_density=.6
    world.node_tree.links.new(sky.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=.24
else:
    bg.inputs[0].default_value=(.85,.89,.95,1)
    bg.inputs[1].default_value=.85
if job['sunlight']:
    sun=item('Sun',bpy.data.lights.new('Sun','SUN'))
    sun.rotation_euler=(-direction).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=4
    sun.data.color=(1,.86,.66)
    sun.data.angle=.045
x0,y0,z0,x1,y1,z1=job['bounds']
cx,cy=(x0+x1)/2,(y0+y1)/2
ground=z0-.003
if not clay and all(job['bounds'][i]<x<job['bounds'][i+3] for i,x in enumerate(cam['eye'])):
    sc.view_settings.exposure=2.1
if job['ground']:
    m=mat('Ground',(.64,.62,.56)) if clay else mat('Meadow',(.23,.30,.095),texture='grass')
    mesh('Site',[(cx+x,cy+y,ground) for x,y in [(-800,-800),(800,-800),(800,800),(-800,800)]],[(0,1,2,3)],m)

def batch():
    return [],[]
def twig(buf,a,b,r):
    vs,fs=buf
    start=len(vs)
    n=(b-a).normalized()
    u=n.orthogonal().normalized()
    v=n.cross(u)
    for p,radius in [(a,r),(b,r*.7)]:
        for i in range(6):
            vs.append(p+radius*(u*cos(i*pi/3)+v*sin(i*pi/3)))
    for i in range(6):
        j=(i+1)%6
        fs.append((start+i,start+j,start+6+j,start+6+i))

def branch(p,vec,r,level):
    end=p+vec
    twig(wood,p,end,r)
    if level:
        for j in range(3):
            a=rand(-pi,pi)
            d=vec*.38+Vector((cos(a),sin(a),rand(-.18,.92)))*vec.length*.53
            branch(p.lerp(end,rand(.65,1)),d,r*.56,level-1)
    else:
        vs,fs=rng.choice(leaves)
        for i in range(70):
            q=end+Vector((rand(-1,1),rand(-1,1),rand(-.8,.8)))*size*.04
            a=rand(-pi,pi)
            u=Vector((cos(a),sin(a),rand(-1,1)))*size*.015
            v=Vector((-sin(a),cos(a),rand(-1,1)))*size*.007
            k=len(vs)
            vs.extend([q-u,q+v,q+u,q-v])
            fs.append((k,k+1,k+2,k+3))

if job['trees']:
    wood=batch()
    leaves=[batch() for _ in range(4)]
    for x,y in [(x0-5,y0-1),(x1+6,y0+2),(x0-4,y1+4),(x1+4,y1+6),(cx-1,y1+10)]:
        size=rand(6,10)
        root=Vector((x,y,ground))
        trunk=root+Vector((.25,-.2,size*.41))
        twig(wood,root,trunk,size*.024)
        for i in range(9):
            a=i*2.4
            branch(root.lerp(trunk,rand(.63,1)),Vector((.19*cos(a),.19*sin(a),rand(.18,.4)))*size,size*.012,3)
    mesh('Branches',*wood,mat('Bark',(.105,.068,.038)))
    for i,buf in enumerate(leaves):
        mesh('Foliage',*buf,mat('Leaf',[(.051,.105,.018),(.16,.23,.04),(.24,.31,.05),(.083,.16,.026)][i]))
if job['ground'] and not clay:
    for ring in range(3):
        vs,fs=batch()
        radius=max(x1-x0,y1-y0)+55+ring*34
        color=[(.08,.14,.065),(.14,.22,.17),(.28,.39,.39)][ring]
        for j in range(401):
            angle=2*pi*j/400
            h=radius*(.065+.04*ring+.028*cos(angle*8+ring*3)+.013*sin(angle*21)+rand(-.006,.006))
            for z in [0,h]:
                vs.append((cx+cos(angle)*radius,cy+sin(angle)*radius,ground+z))
            if j:fs.append((2*j-2,2*j-1,2*j+1,2*j))
        mesh('Distant landscape',vs,fs,mat('Hills',color))
    for color in [(.18,.24,.048),(.29,.32,.075),(.08,.14,.026)]:
        vs,fs=batch()
        for i in range(32000):
            x,y=rand(x0-10,x1+10),rand(y0-10,y1+10)
            if x0<=x<=x1 and y0<=y<=y1:continue
            k=len(vs)
            vs.extend([(x,y,ground),(x+.012,y+.009,ground),(x+rand(-.04,.04),y+.025,ground+rand(.025,.12))])
            fs.append((k,k+1,k+2))
        mesh('Grass',vs,fs,mat('Grass',color))
if job['style']=='depth':
    sc.cycles.use_denoising=False
    sc.view_settings.view_transform='Raw'
    sc.view_settings.look='None'
    sc.view_settings.exposure=0
    bg.inputs[1].default_value=0
    depth=bpy.data.materials.new('Camera depth')
    depth.use_nodes=True
    nodes=depth.node_tree.nodes
    link=depth.node_tree.links.new
    remap=nodes.new('ShaderNodeMapRange')
    remap.inputs[2].default_value=job['far']
    remap.inputs[3].default_value=1
    remap.inputs[4].default_value=0
    link(nodes.new('ShaderNodeCameraData').outputs['View Z Depth'],remap.inputs[0])
    emission=nodes.new('ShaderNodeEmission')
    link(remap.outputs[0],emission.inputs[0])
    link(emission.outputs[0],nodes.get('Material Output').inputs[0])
    sc.view_layers[0].material_override=depth
bpy.ops.render.render(write_still=True)
# Edge-aware fallback for builds without OpenImageDenoise.
if not sc.cycles.use_denoising and job['style']!='depth':
    import numpy as np
    image=bpy.data.images.load(dest)
    w,h=image.size
    pixels=np.empty(w*h*4,dtype=np.float32)
    image.pixels.foreach_get(pixels)
    rgba=pixels.reshape(h,w,4)
    rgb=np.sqrt(rgba[:,:,:3])
    for step in [1,2]:
        avg=np.zeros_like(rgb)
        total=np.zeros((h,w,1),dtype=np.float32)
        padded=np.pad(rgb,((step,step),(step,step),(0,0)),mode='edge')
        for y in range(3):
            for x in range(3):
                other=padded[y*step:y*step+h,x*step:x*step+w]
                weight=np.exp(-np.sum((other-rgb)**2,axis=2,keepdims=True)*42)
                avg+=weight*other
                total+=weight
        rgb=avg/total
    rgba[:,:,:3]=rgb**2
    image.pixels.foreach_set(pixels)
    image.save()
