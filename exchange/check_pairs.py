"""Recompute flagged junction volumes in both IFCs, using world-space solids."""
import json
import sys
from pathlib import Path
import numpy as np
from manifold3d import Mesh64, Manifold, Error
from check_storeys import ifc, shape, settings, require

source, folder = map(Path, sys.argv[1:3])
original = ifc.open(str(source))
export = ifc.open(str(folder / 'Profiles.ifc'))
walls = {w.Name: w for w in export.by_type('IfcWall')}
settings.set('use-world-coords', True)


def solid(wall):
    obj = ifc.geom.create_shape(settings, wall)
    mesh = Mesh64(np.array(shape.get_vertices(obj.geometry), dtype=np.float64),
                  np.array(shape.get_faces(obj.geometry), dtype=np.uint64))
    mesh.merge()
    body = Manifold(mesh)
    require(body.status() == Error.NoError and body.volume() > 0, wall.GlobalId)
    return body


def overlap(a, b):
    cut = solid(a) ^ solid(b)
    require(cut.status() == Error.NoError, 'Intersection failed')
    return round(cut.volume()*1e6, 5)


rows = []
for pair in json.loads((folder / (sys.argv[3] if len(sys.argv)>3 else 'Intersections.json')).read_text()):
    a, b = walls[pair['a']], walls[pair['b']]
    gap = solid(a).min_gap(solid(b), 0.01)
    rows.append(dict(**pair, exportGapMm=round(gap*1000, 6), guidA=a.GlobalId, guidB=b.GlobalId,
                     sourceCm3=overlap(original.by_guid(a.GlobalId), original.by_guid(b.GlobalId)),
                     exportCm3=overlap(a, b)))
print(json.dumps(rows, indent=2))
