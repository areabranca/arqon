"""Audit Schependomlaan schedules against meshes in the same pinned source IFC."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import ifcopenshell as ifc
import ifcopenshell.geom
from ifcopenshell.util import element, shape
from residential import DIGEST, settings


def audit(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the pinned design IFC')
    model = ifc.open(str(path))
    summary = {}
    rows = []
    for kind in ['IfcWall', 'IfcSlab', 'IfcDoor', 'IfcWindow']:
        products = model.by_type(kind)
        hosts = kind in ('IfcWall', 'IfcSlab')
        metric = 'NetVolume' if hosts else ('Area' if kind == 'IfcDoor' else 'GrossArea')
        stats = dict(count=len(products), matched=0, review=0, missing=0, unavailable=0)
        summary[kind] = stats
        for item in products:
            quantities = element.get_psets(item, qtos_only=True).get('BaseQuantities', {})
            expected = quantities.get(metric)
            row = dict(guid=item.GlobalId, kind=kind, metric=metric, scheduled=expected)
            rows.append(row)
            if expected is None:
                status = 'missing'
            else:
                try:
                    if hosts:
                        mesh = ifc.geom.create_shape(settings, item)
                        # Signed tetrahedral volume is unreliable for open meshes.
                        faces = shape.get_faces(mesh.geometry)
                        edges = Counter((f[i-1], f[i]) for f in faces for i in range(3))
                        if not edges or any(n != 1 or edges[b, a] != 1 for (a, b), n in edges.items()):
                            row['reason'] = 'Open or non-manifold mesh'
                            raise RuntimeError(row['reason'])
                        actual = abs(shape.get_volume(mesh.geometry))
                    else:
                        # The pinned file uses mm for lengths, m² and m³ for quantities.
                        actual = item.OverallWidth * item.OverallHeight / 1e6
                except (RuntimeError, TypeError):
                    status = 'unavailable'
                else:
                    delta = actual - expected
                    row.update(measured=actual, delta=delta)
                    status = 'matched' if abs(delta) <= max(.0001, .001*expected) else 'review'
            if not hosts and status == 'review':
                width, height = quantities.get('Width'), quantities.get('Height')
                row.update(overallWidthMm=item.OverallWidth, overallHeightMm=item.OverallHeight,
                           scheduleWidthMm=width, scheduleHeightMm=height)
                if not width or not height or not expected:
                    basis = 'invalidDimensions'
                elif abs(width * height / 1e6 - expected) <= max(.0001, .001 * expected):
                    basis = 'scheduleDimensions'
                else:
                    basis = 'unexplained'
                row['basis'] = basis
                stats.setdefault('reviewBasis', {}).setdefault(basis, 0)
                stats['reviewBasis'][basis] += 1
            stats[status] += 1
            row['status'] = status
    return dict(sourceSHA256=DIGEST, summary=summary, rows=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.source), indent=2, allow_nan=False))
