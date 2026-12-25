"""Generate Studio's read-only, millimetre-quantized Schependomlaan reference."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys
import ifcopenshell as ifc
import ifcopenshell.geom
from ifcopenshell.util import shape
import numpy as np
from residential import DIGEST, settings


def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the pinned Schependomlaan design IFC')
    model = ifc.open(str(path))
    settings.set('mesher-linear-deflection', .003)
    settings.set('mesher-angular-deflection', .65)
    groups, skipped = {}, []
    kinds = ['Wall', 'Slab', 'Door', 'Window', 'Stair', 'Beam', 'Column', 'Railing',
             'Member', 'FlowSegment', 'BuildingElementPart']
    for kind in kinds:
        for product in model.by_type('Ifc'+kind):
            try:
                mesh = ifc.geom.create_shape(settings, product)
                vertices = np.rint(shape.get_vertices(mesh.geometry)*1000).astype(int)
                faces = shape.get_faces(mesh.geometry)
                if not len(faces):
                    raise ValueError()
            except (RuntimeError, ValueError):
                skipped.append(product.GlobalId)
                continue
            # Slabs belong to the storey that stands on them.
            low, high = vertices[:, 2].min(), vertices[:, 2].max()
            level = int((high+300)//3000 if kind == 'Slab' else (low+400)//3000)
            if high < -400 or level > 3 or low >= 11900:
                skipped.append(product.GlobalId)
                continue
            level = max(0, level)
            vertices[:, 2] -= level*3000
            vertices[:, 1] *= -1
            g = groups.setdefault((level, kind), dict(level=level, kind=kind, ids=[], xyz=[], indices=[]))
            g.setdefault('ends', []).append(len(g['indices'])+faces.size)
            g['ids'].append(product.GlobalId)
            g['indices'].extend((faces.ravel()+len(g['xyz'])//3).tolist())
            g['xyz'].extend(vertices[:, [0,2,1]].ravel().tolist())
    return dict(source=DIGEST, groups=list(groups.values()), excluded=skipped)


if __name__ == '__main__':
    data = extract(Path(sys.argv[1]))
    for g in data['groups']:
        print(g['level'],g['kind'],len(g['ids']),len(g['indices'])//3)
    raw = json.dumps(data, separators=(',', ':')).encode()
    Path(sys.argv[2]).write_bytes(base64.b64encode(gzip.compress(raw, mtime=0)))
