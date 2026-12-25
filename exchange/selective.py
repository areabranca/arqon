"""Build a conservative editable subset of the pinned Schependomlaan reference."""
import base64
import gzip
import json
from pathlib import Path
import numpy as np
import shapely as geo
import sys
import ifcopenshell as ifc
from residential import DIGEST
import hashlib


def candidates(ref, model):
    fills, walls = [], []
    for group in ref['groups']:
        kind = group['kind']
        if kind not in ['Door','Window','Wall']:
            continue
        level = group['level']
        xyz = np.asarray(group['xyz'])[:, None].reshape(-1,3)[:, [0,2,1]]
        xyz[:,1] *= -1
        start = 0
        for guid, end in zip(group['ids'], group['ends'], strict=True):
            triangles = xyz[group['indices'][start:end]].reshape(-1,3,3)
            start = end
            lo, hi = triangles.min((0,1)), triangles.max((0,1))
            axis = int(np.argmax((hi-lo)[:2]))
            if kind == 'Wall':
                walls.append((guid,level,axis,lo,hi,triangles))
            else:
                product=model.by_guid(guid)
                if product.OverallHeight and product.OverallWidth:
                    fills.append((guid,level,axis,lo,hi,kind.lower()))
    result=[]
    for guid,level,axis,lo,hi,tris in walls:
        u,v = axis,1-axis
        t=int(hi[v]-lo[v])
        center=int(round((int(lo[v])+int(hi[v]))/2))
        if not (20<=t<=500 and hi[u]-lo[u]>t and -380<=lo[2]<hi[2]<=2620):
            continue
        face=geo.union_all([p for triangle in tris for p in [geo.Polygon(triangle[:,[u,2]])] if p.area])
        box=geo.box(lo[u],lo[2],hi[u],hi[2])
        # Projection alone would overestimate a tapered wall or a partial recess.
        a,b,c=(tris-lo).transpose(1,0,2)
        volume=abs(np.einsum('ij,ij->',a,np.cross(b,c)))/6
        if not face.area or abs(volume-face.area*t)>1:
            continue
        cuts=[]
        for hole in geo.get_parts(box.difference(face)):
            if hole.is_empty: continue
            x,z,X,Z=map(int,hole.bounds)
            if hole.area!= (X-x)*(Z-z) or min(x-lo[u],hi[u]-X)<t/2:
                break
            matches=[]
            for fid,fl,fa,p,q,kind in fills:
                if fl!=level or fa!=axis or (kind=='door' and z!=lo[2]):
                    continue
                if max(p[v]-hi[v],lo[v]-q[v])>150:
                    continue
                drift=max(abs(x-p[u]),abs(X-q[u]),abs(z-p[2]),abs(Z-q[2]))
                if drift<=150:
                    matches.append((fid,kind,int(drift)))
            if len(matches)!=1:
                break
            fid,kind,drift=matches[0]
            cuts.append(dict(guid=fid,kind=kind,offset=int(x-lo[u]),width=X-x,height=Z-z,
                             sill=int(z-lo[2]),drift=drift))
        else:
            def point(n):
                return [int(n),center] if u==0 else [center,int(n)]
            result.append(dict(guid=guid,level=level,start=point(lo[u]),end=point(hi[u]),
                               thickness=t,base=int(lo[2]),height=int(hi[2]-lo[2]),
                               volume=volume/1e9,cuts=cuts))
    # A fill can belong to only one proposed host.
    from collections import Counter
    used=Counter(c['guid'] for w in result for c in w['cuts'])
    return [w for w in result if all(used[c['guid']]==1 for c in w['cuts'])]


if __name__=='__main__':
    source=Path(sys.argv[1])
    ref=json.loads(gzip.decompress(base64.b64decode(Path(sys.argv[2]).read_bytes())))
    if hashlib.sha256(source.read_bytes()).hexdigest()!=DIGEST or ref['source']!=DIGEST:
        raise ValueError('Wrong source IFC')
    rows=candidates(ref,ifc.open(str(source)))
    Path(sys.argv[3]).write_text(json.dumps(rows,indent=2)+'\n')
