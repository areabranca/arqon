"""Render-only pieces. Local front is -Y. Origin is centre of footprint at base."""
import bpy
import math
import random
from math import sin, cos, pi
from mathutils import Vector


def rgb(code):
    return tuple((int(code[i:i+2],16)/255)**2.2 for i in [1,3,5])


def interiors(job, item, mat, mesh):
    rng=random.Random(9217)
    cache={}

    def surface(color, kind='plain'):
        if (color,kind) in cache:
            return cache[color,kind]
        m=mat(kind,rgb(color),.32 if kind in ('metal','glaze') else .74,
              .85 if kind=='metal' else 0,'plain' if kind in ('metal','glaze','light') else kind)
        shader=m.node_tree.nodes.get('Principled BSDF')
        if kind=='fabric':
            shader.inputs['Sheen Weight'].default_value=.32
        if kind=='light':
            shader.inputs['Emission Color'].default_value=(*rgb(color),1)
            shader.inputs['Emission Strength'].default_value=3.5
        cache[color,kind]=m
        return m

    def finish(p, m, radius=0):
        obj=bpy.context.object
        obj.parent=root
        obj.location=p
        obj.data.materials.append(m)
        if radius:
            mod=obj.modifiers.new('Soft edges','BEVEL')
            mod.width=radius
            mod.segments=7
            mod.harden_normals=True
            obj.modifiers.new('Normals','WEIGHTED_NORMAL')
        return obj

    def box(p,d,m,r=.006):
        bpy.ops.mesh.primitive_cube_add(size=1)
        for v in bpy.context.object.data.vertices:
            v.co=Vector(tuple(x*y for x,y in zip(v.co,d)))
        return finish(p,m,min(r,min(d)*.48))

    def cone(p,b,t,h,m):
        bpy.ops.mesh.primitive_cone_add(vertices=64,radius1=b,radius2=t,depth=h)
        return finish(p,m,min(.005,b/4,t/4,h/4))

    def ball(p,d,m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=20,radius=1)
        o=finish(p,m)
        o.scale=d
        for f in o.data.polygons:
            f.use_smooth=True
        return o

    def branch(a,b,r,m):
        a,b=Vector(a),Vector(b)
        obj=cone((a+b)/2,r,r*.62,(b-a).length,m)
        obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()

    def bulb(p,power):
        if job['style']!='realistic':
            return
        obj=item('Warm glow',bpy.data.lights.new('Light','POINT'))
        obj.parent=root
        obj.location=p
        obj.data.energy=power
        obj.data.color=(1,.63,.36)
        obj.data.shadow_soft_size=.17

    black=surface('#302b26','metal')
    oak=surface('#895b38','wood')
    ivory=surface('#e7decf','stone')
    rust=surface('#aa5135','plaster')
    brass=surface('#cfa162','metal')
    linen=surface('#e3d6c2','fabric')
    glow=surface('#ffd69a','light')
    for asset in job['assets']:
        name=asset['id']
        root=item(name,None)
        root.location=asset['at']
        root.rotation_euler.z=math.radians(asset['rotation'])
        def tint(default,kind):
            return surface(asset.get('color',default),kind)

        if name in ('sofa','chair'):
            fabric=tint('#e0d4c3','fabric')
            n=3 if name=='sofa' else 1
            w=.81*n
            box((0,0,.105),(w+.19,.84,.18),oak,.055)
            box((0,0,.234),(w+.28,1,.25),fabric,.085)
            box((0,.386,.55),(w+.26,.25,.59),fabric,.112)
            for i in [-1,1]:
                box((i*(w/2+.088),0,.45),(.176,1.02,.52),fabric,.088)
            for j in range(n):
                x=(j-(n-1)/2)*.81
                box((x,-.111,.40),(.809,.815,.228),fabric,.098)
                back=box((x,.212,.708),(.809,.25,.548),fabric,.118)
                back.rotation_euler.x=-.19+rng.uniform(-.035,.035)
            if n>1:
                for x,c,a in [(-.98,'#a45232',.26),(-.65,'#c7ab86',-.14),(.95,'#685e49',-.25)]:
                    pillow=box((x,-.047,.72),(.47,.225,.465),surface(c,'fabric'),.109)
                    pillow.rotation_euler=(-.32,a,a*.7)
                    sub=pillow.modifiers.new('Linen','SUBSURF')
                    sub.levels=sub.render_levels=2
                    wrinkle=pillow.modifiers.new('Crease','DISPLACE')
                    wrinkle.texture=bpy.data.textures.new('Fold','CLOUDS')
                    wrinkle.texture.noise_scale=.09
                    wrinkle.strength=.024
        elif name=='rug':
            box((0,0,.0125),(4,3,.025),tint('#bfb39f','fabric'),.012)
            for i in [-1,1]:
                for j in range(3):
                    box((i*(1.9-j*.023),0,.025),(.007,2.95,.002),surface('#736252','fabric'),0)
        elif name=='table':
            top=tint('#d9c6a9','stone')
            cone((0,0,.17),.399,.34,.34,oak)
            for i in range(64):
                a=i*pi/32
                branch((.397*cos(a),.397*sin(a),.01),(.346*cos(a),.346*sin(a),.335),.013,oak)
            cone((0,0,.363),.655,.65,.065,top)
            for j,m in enumerate([black,ivory]):
                book=box((-.21,-.105,.413+j*.036),(.31,.245,.035),m,.004)
                book.rotation_euler.z=.15-j*.25
            cone((.2,.09,.425),.12,.18,.057,black)
            ball((.19,.1,.56),(.11,.11,.128),surface('#684437','glaze'))
            cone((.19,.1,.68),.054,.05,.115,surface('#684437','glaze'))
            for i in range(8):
                end=(.19+rng.uniform(-.25,.25),.1+rng.uniform(-.21,.21),rng.uniform(.87,1.12))
                branch((.19,.1,.7),end,.002,oak)
                ball(end,(.023,.024,.048),surface('#b7a481','fabric')).rotation_euler.y=i*.32
        elif name=='art':
            box((0,0,.755),(2.08,.055,1.51),oak)
            box((0,-.031,.755),(2.042,.012,1.47),ivory)
            ball((.44,-.044,.94),(.365,.005,.365),tint('#b35c3c','plaster'))
            box((-.49,-.045,.65),(.55,.008,1.03),surface('#d0b38b','plaster'))
            ball((-.214,-.054,.53),(.47,.004,.344),surface('#373b33','plaster'))
            box((.526,-.059,.353),(.32,.008,.38),rust)
        elif name=='pendant':
            cone((0,0,.698),.008,.008,.724,black)
            cone((0,0,1.04),.084,.084,.04,black)
            cone((0,0,.36),.065,.047,.16,brass)
            shade=tint('#eddec1','fabric')
            for i in range(4):
                z=.082+i*.067
                r=.485-i*.077
                cone((0,0,z),r,r-.11,.079,shade)
            ball((0,0,.052),(.165,.165,.052),glow)
            bulb((0,0,-.086),9)
        elif name=='lamp':
            cone((0,0,.026),.188,.184,.052,black)
            cone((0,0,.745),.013,.013,1.45,brass)
            cone((0,0,1.44),.255,.16,.315,tint('#dfc7a2','fabric'))
            ball((0,0,1.3),(.101,.101,.063),glow)
            bulb((0,0,1.18),14)
        elif name=='curtain':
            vs,fs=[],[]
            for j in range(33):
                for i in range(193):
                    x=i/192
                    z=j/32
                    vs.append(((x-.5)*(1-.14*z)+.011*sin(8*z+11*x),.094*sin(16*pi*x+.31*cos(9*x+6*z)),z*3.13+.012*sin(9*x)*(1-z)))
                    k=len(vs)-1
                    if i and j:
                        fs.append((k-194,k-193,k,k-1))
            obj=mesh('Drape',vs,fs,tint('#faf5ed','fabric'))
            obj.parent=root
            for f in obj.data.polygons:
                f.use_smooth=True
        elif name=='plant':
            cone((0,0,.24),.186,.258,.48,tint('#baa489','stone'))
            cone((0,0,.48),.236,.236,.009,black)
            branch((0,0,.4),(.06,0,1.54),.036,oak)
            foliage=[surface(c) for c in ['#58623a','#465333','#748552','#38402b']]
            leaves=[([],[]) for _ in foliage]
            for i in range(15):
                a=i*2.39
                h=.68+i*.055
                end=Vector((.47*cos(a),.47*sin(a),h+rng.uniform(.36,.86)))
                start=Vector((.038,0,h))
                branch(start,end,.013,oak)
                for j in range(5):
                    p=start.lerp(end,.36+j*.15)
                    q=p+Vector((rng.uniform(-.21,.21),rng.uniform(-.2,.2),rng.uniform(.08,.27)))
                    branch(p,q,.005,oak)
                    for k in range(6):
                        pos=p.lerp(q,k/6)
                        vs,fs=rng.choice(leaves)
                        n=len(vs)
                        angle=rng.uniform(0,2*pi)
                        u=Vector((cos(angle),sin(angle),rng.uniform(-.4,.85)))*.154
                        v=Vector((-sin(angle),cos(angle),.17))*.033
                        vs.extend([pos,pos+.43*u+v,pos+.5*u+Vector((0,0,.015)),pos+.43*u-v,pos+u])
                        fs.extend([(n,n+1,n+2),(n,n+2,n+3),(n+1,n+4,n+2),(n+2,n+4,n+3)])
            for (vs,fs),m in zip(leaves,foliage):
                mesh('Foliage',vs,fs,m).parent=root
        else:
            bpy.ops.import_scene.gltf(filepath=job['library']['paths'][name])
            objects=list(bpy.context.selected_objects)
            if not objects or any(o.type not in ('MESH','EMPTY') for o in objects):
                raise ValueError('Expected static GLB meshes')
            for o in objects:
                if not o.parent:
                    o.parent=root
        if 'size' in asset:
            bpy.context.view_layer.update()
            corners=[o.matrix_local @ Vector(p) for o in root.children if o.type=='MESH' for p in o.bound_box]
            if not corners:
                raise ValueError('Cannot size a nested GLB')
            axes=list(zip(*corners))
            root.scale=[n/max(.0001,max(a)-min(a)) for n,a in zip(asset['size'],axes)]
