"""Opt-in local blind-spot regression. Never write the Cycles input."""
import bpy
import json
import struct
import zlib
import numpy as np
from pathlib import Path


def png(path, pixels):
    h,w,c=pixels.shape
    def chunk(tag, b):
        return struct.pack('>I',len(b))+tag+b+struct.pack('>I',zlib.crc32(tag+b))
    header=struct.pack('>2I5B',w,h,8,2 if c==3 else 0,0,0,0)
    rows=b''.join(b'\0'+row.tobytes() for row in pixels)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))


def pixels(path):
    im=bpy.data.images.load(str(path),check_existing=False)
    im.colorspace_settings.name='Non-Color'
    w,h=im.size
    buf=np.empty(w*h*4,dtype=np.float32)
    im.pixels.foreach_get(buf)
    bpy.data.images.remove(im)
    return np.rint(255*buf.reshape(h,w,4)[::-1,:,:3]).clip(0,255).astype(np.uint8)


def guides(sc,job,root):
    # A single opaque primary ray per pixel, with no glass or lighting leakage.
    sc.render.filepath=str(root/'guide.png')
    sc.render.dither_intensity=0
    sc.view_settings.use_white_balance=False
    sc.view_settings.view_transform='Raw'
    sc.view_settings.look='None'
    sc.view_settings.exposure=0
    sc.cycles.use_denoising=False
    sc.cycles.samples=1
    sc.cycles.use_adaptive_sampling=False
    sc.cycles.filter_width=.01
    sc.world.node_tree.nodes.get('Background').inputs[1].default_value=0
    for o in sc.objects:
        o.color={'architecture':(1,0,0,1),'asset':(0,1,0,1)}.get(o.get('arqon_role'),(0,0,0,1))
    m=bpy.data.materials.new('Masks')
    m.use_nodes=True
    nodes,link=m.node_tree.nodes,m.node_tree.links.new
    remap=nodes.new('ShaderNodeMapRange')
    remap.inputs[2].default_value=job['far']
    remap.inputs[3].default_value=1
    remap.inputs[4].default_value=0
    link(nodes.new('ShaderNodeCameraData').outputs['View Z Depth'],remap.inputs[0])
    split=nodes.new('ShaderNodeSeparateXYZ')
    link(nodes.new('ShaderNodeObjectInfo').outputs['Color'],split.inputs[0])
    combine=nodes.new('ShaderNodeCombineXYZ')
    for i,channel in enumerate([split.outputs[0],split.outputs[1],remap.outputs[0]]):
        link(channel,combine.inputs[i])
    emit=nodes.new('ShaderNodeEmission')
    link(combine.outputs[0],emit.inputs[0])
    link(emit.outputs[0],nodes.get('Material Output').inputs[0])
    sc.view_layers[0].material_override=m
    bpy.ops.render.render(write_still=True)
    return pixels(root/'guide.png')


def enhance(sc,job,dest):
    root=Path(dest).parent
    original=pixels(dest)
    guide=guides(sc,job,root)
    depth=guide[:,:,2]
    labels=np.where(guide[:,:,0]>128,1,np.where(guide[:,:,1]>128,2,0))
    png(root/'depth.png',depth[:,:,None])
    png(root/'mask.png',np.array([[0,0,0],[255,0,0],[0,255,0]],dtype=np.uint8)[labels])
    # Exclude context, contours, high-contrast details and depth discontinuities.
    valid=labels>0
    valid[:2]=valid[-2:]=False
    valid[:,:2]=valid[:,-2:]=False
    for off in (1,2,-1,-2):
        for axis in (0,1):
            valid &= labels==np.roll(labels,off,axis)
            valid &= np.abs(depth.astype(np.int16)-np.roll(depth,off,axis))<=2
            valid &= np.max(np.abs(original.astype(np.int16)-np.roll(original,off,axis)),axis=2)<30
    png(root/'editable.png',255*valid[:,:,None].astype(np.uint8))
    # Fit a single hidden layer random-feature network to this exposure alone.
    # Predict centre RGB from eight neighbours, never the centre itself.
    rng=np.random.default_rng(36)
    weights=rng.standard_normal((26,24),dtype=np.float32)*.32
    locations=np.flatnonzero(valid)
    result=original.copy()
    def features(loc):
        y,x=np.unravel_index(loc,valid.shape)
        around=np.stack([original[y+i,x+j] for i,j in [(0,1),(0,-1),(1,0),(-1,0),(-1,-1),(1,1),(-1,1),(1,-1)]],axis=1).astype(np.float32)
        mean=around.mean(axis=1)
        fields=np.column_stack(((around-mean[:,None,:]).reshape(len(x),24)/12,depth[y,x]/255,labels[y,x]-1)).astype(np.float32)
        hidden=np.tanh(fields@weights)
        return mean,np.column_stack((hidden,fields,np.ones(len(x),dtype=np.float32)))
    n=min(len(locations),40000)
    if n>=256:
        sample=rng.choice(locations,n,replace=False)
        mean,train=features(sample)
        target=original.reshape(-1,3)[sample]-mean
        beta=np.linalg.solve(train.T@train+np.eye(train.shape[1])*10,train.T@target).astype(np.float32)
        for k in range(0,len(locations),32768):
            loc=locations[k:k+32768]
            mean,fields=features(loc)
            current=original.reshape(-1,3)[loc]
            adjustment=np.clip(.68*(mean+fields@beta-current),-8,8)
            result.reshape(-1,3)[loc]=np.rint(current+adjustment).clip(0,255)
    png(root/'enhanced.png',result)
    report={'method':'local-blind-spot-elm-v1','trainingPixels':n,'eligiblePixels':len(locations),
            'changedPixels':int(np.count_nonzero(np.any(result!=original,axis=2))),
            'maxChannelDelta':int(np.abs(result.astype(np.int16)-original).max())}
    (root/'enhancement.json').write_text(json.dumps(report),encoding='utf8')
