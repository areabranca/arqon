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
library=job.get('library',{})
if job['profile']=='exterior':
    sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.045
    sc.cycles.sample_clamp_indirect=3
    sc.cycles.blur_glossy=.8
if job['profile']=='interior':
    sc.cycles.sample_clamp_indirect=2
    sc.cycles.blur_glossy=1
    sc.cycles.diffuse_bounces=3
    sc.cycles.use_light_tree=True
    sc.cycles.use_adaptive_sampling=True
    sc.cycles.adaptive_threshold=.055
if job['temperature']!=6500 and job['style']=='realistic':
    sc.view_settings.use_white_balance=True
    sc.view_settings.white_balance_temperature=job['temperature']
sc.render.resolution_x=job['width']
sc.render.resolution_y=job['height']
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

def mat(name,color,rough=.75,metal=0,texture='plain',scale=1):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nodes,link=m.node_tree.nodes,m.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    if texture=='glass':
        shader.inputs['Metallic'].default_value=1
        shader.inputs['IOR'].default_value=1.48
        # Thin glass with Fresnel reflections and tinted transmission.
        mix=nodes.new('ShaderNodeMixShader')
        clear=nodes.new('ShaderNodeBsdfTransparent')
        clear.inputs[0].default_value=(.75,.80,.79,1)
        fresnel=nodes.new('ShaderNodeFresnel')
        fresnel.inputs[0].default_value=1.6
        link(fresnel.outputs[0],mix.inputs[0])
        link(shader.outputs[0],mix.inputs[2])
        link(clear.outputs[0],mix.inputs[1])
        link(mix.outputs[0],nodes.get('Material Output').inputs[0])
    elif texture not in ('plain','metal'):
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value={'grass':.65,'stone':3,'fabric':290,'wood':3,'tile':6,'plaster':105,'concrete':2}.get(texture,35)/scale
        noise.inputs['Detail'].default_value=5
        uv=nodes.new('ShaderNodeTexCoord')
        mapping=nodes.new('ShaderNodeMapping')
        if texture=='wood':mapping.inputs['Scale'].default_value=(15,3,1)
        link(uv.outputs['Object'],mapping.inputs[0])
        link(mapping.outputs[0],noise.inputs[0])
        ramp=nodes.new('ShaderNodeValToRGB')
        low,high=ramp.color_ramp.elements
        low.position=.26
        high.position=.73
        low.color=(*[c*(.23 if texture=='grass' else .42 if texture=='wood' else .85 if texture=='plaster' else .63) for c in color],1)
        high.color=(*color,1)
        link(noise.outputs[0],ramp.inputs[0])
        base=ramp.outputs[0]
        if texture=='tile':
            tile=nodes.new('ShaderNodeTexBrick')
            link(uv.outputs['Object'],tile.inputs['Vector'])
            tile.offset=0
            tile.inputs['Scale'].default_value=1/scale
            tile.inputs['Brick Width'].default_value=.6
            tile.inputs['Row Height'].default_value=.6
            tile.inputs['Mortar Size'].default_value=.002
            tile.inputs['Mortar'].default_value=(.105,.096,.083,1)
            for i in [1,2]:link(base,tile.inputs[i])
            base=tile.outputs[0]
        link(base,shader.inputs['Base Color'])
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.07 if texture=='grass' else .00025 if texture=='fabric' else .002
        link(noise.outputs[0],bump.inputs['Height'])
        if texture=='fabric':
            link(bump.outputs[0],shader.inputs['Normal'])
            return m
        micro=nodes.new('ShaderNodeTexNoise')
        micro.inputs['Scale'].default_value=235/scale
        link(mapping.outputs[0],micro.inputs[0])
        grain=nodes.new('ShaderNodeBump')
        grain.inputs['Distance'].default_value=.00065
        link(micro.outputs[0],grain.inputs['Height'])
        link(bump.outputs[0],grain.inputs['Normal'])
        link(grain.outputs[0],shader.inputs['Normal'])
    return m

def mesh(name,verts,faces,material):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(material)
    return item(name,data)

def apply_maps(m,maps,scale):
    nodes,link=m.node_tree.nodes,m.node_tree.links.new
    shader=nodes.get('Principled BSDF')
    coords=nodes.new('ShaderNodeTexCoord')
    mapping=nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value=(1/scale,)*3
    link(coords.outputs['Object'],mapping.inputs[0])
    def sample(key):
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=bpy.data.images.load(maps[key])
        tex.projection='BOX'
        tex.projection_blend=.12
        if key!='color':
            tex.image.colorspace_settings.name='Non-Color'
        link(mapping.outputs[0],tex.inputs[0])
        return tex.outputs[0]
    for key,socket in [('color','Base Color'),('roughness','Roughness')]:
        if key in maps:
            link(sample(key),shader.inputs[socket])
    normal=None
    if 'normal' in maps:
        node=nodes.new('ShaderNodeNormalMap')
        node.space='OBJECT'
        link(sample('normal'),node.inputs['Color'])
        normal=node.outputs[0]
    if 'height' in maps:
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.004
        link(sample('height'),bump.inputs['Height'])
        if normal is not None:
            link(normal,bump.inputs['Normal'])
        normal=bump.outputs[0]
    if normal is not None:
        link(normal,shader.inputs['Normal'])

# Context is always separate from compiled geometry.
for group in job['groups']:
    n=group['color']
    rgb=[((n>>s&255)/255)**2.2 for s in (16,8,0)]
    surface=mat('Clay',(.76,.73,.68)) if clay else mat('Project',rgb,group['rough'],group['metal'],group['texture'],group['scale'])
    if job['style']=='realistic' and group.get('id') in library.get('maps',{}):
        apply_maps(surface,library['maps'][group['id']],group['scale'])
    mesh('Arqon',group['vertices'],group['faces'],surface)['arqon_role']='architecture'
camera=item('Camera',bpy.data.cameras.new('View'))
sc.camera=camera
cam=job['camera']
camera.location=cam['eye']
camera.rotation_euler=(Vector(cam['target'])-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=cam['lens']
# Two-point architectural perspective, with a shifted sensor to preserve aim.
delta=Vector(cam['target'])-camera.location
run=math.hypot(delta.x,delta.y)
if job['profile']=='exterior' and not cam.get('ortho') and run>0 and abs(delta.z)<run*.6:
    camera.rotation_euler=Vector((delta.x,delta.y,0)).to_track_quat('-Z','Y').to_euler()
    camera.data.shift_y=delta.z*cam['lens']/(run*camera.data.sensor_width)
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
if library.get('environment') and job['style']=='realistic':
    env=world.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image=bpy.data.images.load(library['environment'])
    world.node_tree.links.new(env.outputs[0],bg.inputs[0])
elif job['sky']:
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
ground=job.get('groundLevel',z0-.003)
if not clay and all(job['bounds'][i]<x<job['bounds'][i+3] for i,x in enumerate(cam['eye'])):
    sc.view_settings.exposure=2.1
if job.get('exposure') is not None:
    sc.view_settings.exposure=job['exposure']
for light in job['lights']:
    lamp=item('Interior',bpy.data.lights.new('Area','AREA'))
    lamp.visible_glossy=False
    lamp.location=light['at']
    lamp.data.energy=light['watts']
    lamp.data.shape='DISK'
    lamp.data.size=light.get('size',.8)
    if 'target' in light:
        lamp.rotation_euler=(Vector(light['target'])-lamp.location).to_track_quat('-Z','Y').to_euler()
    lamp.data.color=tuple((int(light['color'][i:i+2],16)/255)**2.2 for i in [1,3,5])
if job['ground']:
    m=mat('Ground',(.64,.62,.56)) if clay else mat('Meadow',(.19,.235,.075),texture='grass')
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
    locations=[(x0-5,y0-1),(x1+6,y0+2),(x0-4,y1+4),(x1+4,y1+6),(cx-1,y1+10)]
    for x,y,size in job.get('treePositions',[(x,y,rand(6,10)) for x,y in locations]):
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
    if job['trees']:
        # Smaller clustered plantings outside the building bounds.
        clusters=[batch() for _ in range(4)]
        for tx,ty,sz in job.get('treePositions',[(x,y,7) for x,y in locations]):
            for i in range(55):
                x,y=tx+rand(-4,4),ty+rand(-4,4)
                if x0-1<x<x1+1 and y0-1<y<y1+1:continue
                h=rand(.3,1.8)
                for j in range(310):
                    vs,fs=rng.choice(clusters)
                    a=rand(0,2*pi)
                    r=rand(0,.52)
                    pos=Vector((x+r*cos(a),y+r*sin(a),ground+h*rand(.32,1)*(1-r*r*2)))
                    u=Vector((cos(a),sin(a),rand(-.4,.85)))*.09
                    v=Vector((-sin(a),cos(a),rand(-.5,.5)))*.038
                    n=len(vs)
                    vs.extend([pos-u,pos+v,pos+u,pos-v])
                    fs.append((n,n+1,n+2,n+3))
        for buf,c in zip(clusters,[(.12,.17,.052),(.044,.094,.023),(.25,.29,.068),(.08,.13,.025)]):
            if buf[0]:mesh('Hedge',*buf,mat('Hedge',c))
    for ring in range(3):
        vs,fs=batch()
        radius=max(x1-x0,y1-y0)+55+ring*34
        color=[(.11,.155,.095),(.175,.24,.19),(.29,.36,.36)][ring]
        for j in range(401):
            angle=2*pi*j/400
            h=radius*(.03+.018*ring+.018*cos(angle*8+ring*3)+.008*sin(angle*21)+rand(-.006,.006))
            for z in [0,h]:
                vs.append((cx+cos(angle)*radius,cy+sin(angle)*radius,ground+z))
            if j:fs.append((2*j-2,2*j-1,2*j+1,2*j))
        mesh('Distant landscape',vs,fs,mat('Hills',color))
    # A path or isolated step can extend the overall bounds far beyond the house.
    # Rasterise near-grade projections into a sparse grid for grass exclusion.
    apron=set()
    budget=300000
    cell=.20
    if job['profile']=='exterior':
        for group in job['groups']:
            for face in group['faces']:
                pts=[group['vertices'][i] for i in face]
                if min(p[2] for p in pts)>ground+.14 or max(p[2] for p in pts)<ground-.02:continue
                xs,ys,_=zip(*pts)
                xlo,xhi=math.floor(min(xs)/cell),math.floor(max(xs)/cell)
                ylo,yhi=math.floor(min(ys)/cell),math.floor(max(ys)/cell)
                budget-=(xhi-xlo+1)*(yhi-ylo+1)
                if budget<0 or len(apron)>75000:
                    apron=None
                    break
                apron.update((u,v) for u in range(xlo,xhi+1) for v in range(ylo,yhi+1))
            if apron is None:break
    for color in [(.14,.20,.035),(.34,.32,.085),(.058,.105,.021)]:
        vs,fs=batch()
        for i in range(32000):
            x,y=rand(x0-10,x1+10),rand(y0-10,y1+10)
            if job['profile']=='exterior' and apron is not None:
                if (math.floor(x/cell),math.floor(y/cell)) in apron:continue
            elif x0<=x<=x1 and y0<=y<=y1:continue
            k=len(vs)
            vs.extend([(x,y,ground),(x+.012,y+.009,ground),(x+rand(-.04,.04),y+.025,ground+rand(.025,.12))])
            fs.append((k,k+1,k+2))
        mesh('Grass',vs,fs,mat('Grass',color))
if job.get('assets'):
    existing=set(sc.objects)
    import runpy, os
    runpy.run_path(os.path.join(os.path.dirname(__file__),'interiors.py'))['interiors'](job,item,mat,mesh)
    for obj in set(sc.objects)-existing:
        obj['arqon_role']='asset'
# Opaque clay closes glazed openings. Light an enclosed view from the camera.
if clay and (job['profile']=='interior' or all(job['bounds'][i]<x<job['bounds'][i+3] for i,x in enumerate(cam['eye']))):
    fill=item('Clay studio',bpy.data.lights.new('Softbox','AREA'))
    fill.location=camera.location
    fill.rotation_euler=camera.rotation_euler
    fill.data.shape='DISK'
    fill.data.size=2
    fill.data.energy=310
if clay and job['assets']:
    sc.view_layers[0].material_override=mat('Clay',(.76,.73,.68))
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
    for step in ([1,2,3] if job['profile']=='interior' and job['samples']<16 else [1,2]):
        avg=np.zeros_like(rgb)
        total=np.zeros((h,w,1),dtype=np.float32)
        padded=np.pad(rgb,((step,step),(step,step),(0,0)),mode='edge')
        for y in range(3):
            for x in range(3):
                other=padded[y*step:y*step+h,x*step:x*step+w]
                weight=np.exp(-np.sum((other-rgb)**2,axis=2,keepdims=True)*(27 if job['profile']=='interior' else 42))
                avg+=weight*other
                total+=weight
        rgb=avg/total
    rgba[:,:,:3]=rgb**2
    image.pixels.foreach_set(pixels)
    image.save()

if job.get('enhance'):
    import runpy, os, traceback
    try:
        runpy.run_path(os.path.join(os.path.dirname(__file__),'enhance.py'))['enhance'](sc,job,dest)
    except Exception:
        traceback.print_exc()
