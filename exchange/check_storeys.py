"""Check public-model single and adjacent storey exports with IfcOpenShell."""
import hashlib
import json
import sys
from pathlib import Path

import ifcopenshell as ifc
from ifcopenshell.util import shape, element
from construction import require, schema_check, settings


def measure(product):
    mesh = ifc.geom.create_shape(settings, product)
    points = shape.get_vertices(mesh.geometry)
    return (abs(shape.get_volume(mesh.geometry)), points.min(axis=0), points.max(axis=0))


def check(source, folder):
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    original = ifc.open(str(source))
    results = []
    for path in sorted([*folder.glob('L*.json'), *folder.glob('Building.json')]):
        report = json.loads(path.read_text())
        require(report['link']['digest'] == digest, 'Different input file')
        model = ifc.open(str(path.with_suffix('.ifc')))
        schema_check(model)
        rows = {r['guid']: r for r in report['rows'] if r['status'] == 'proposed'}
        walls = model.by_type('IfcWall')
        require(len(walls) == len(rows) == report['proposed'], 'Count mismatch')
        require({w.GlobalId for w in walls} == set(rows), 'Identity mismatch')
        net, measured, drift, edge = 0., 0., 0., 0.
        boxes = []
        for wall in walls:
            old = original.by_guid(wall.GlobalId)
            require(old.is_a('IfcWall'), 'Different IFC type')
            require(element.get_container(wall).Name == rows[wall.GlobalId].get('floor', report['floor']), 'Wrong level')
            before, a, b = measure(old)
            after, c, d = measure(wall)
            drift = max(drift, abs(before-after))
            edge = max(edge, abs(c-a).max(), abs(d-b).max())
            net += after
            measured += before
            require(abs(rows[wall.GlobalId]['authoredM3']-after) < 1e-6, 'Quantity mismatch')
            # This pilot contains rectangular solid wall segments without cuts.
            require(abs((d-c).prod()-after) < 1e-6, 'Expected rectangular solid')
            for lo, hi in boxes:
                require(any(min(y, v)-max(x, u) <= 1e-7 for x, y, u, v in zip(c, d, lo, hi)),
                        'Intersecting solids')
            boxes.append((c, d))
        require(abs(net-report['authoredM3']) < 1e-6, 'Total volume mismatch')
        results.append(dict(floor=path.stem, walls=len(walls), schemaIssues=0,
                            originalM3=round(measured, 9), exportedM3=round(net, 9),
                            maxVolumeDifferenceM3=round(drift, 9),
                            maxBoundDifferenceMm=round(edge*1000, 6), overlappingPairs=0))
        print(path.name, results[-1], file=sys.stderr, flush=True)
    require(len(results) > 0, 'No storey reports')
    return results


if __name__ == '__main__':
    print(json.dumps(check(Path(sys.argv[1]), Path(sys.argv[2])), indent=2))
