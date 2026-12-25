"""Reproduce the Schependomlaan space study from the pinned design IFC."""
import argparse
import hashlib
import json
from pathlib import Path
import ifcopenshell as ifc
import ifcopenshell.geom
from ifcopenshell.util import element, placement, shape, unit
import shapely as geo

DIGEST = '2c3565ca1904f2aa61adab92024cf3755b2c5b21a498144d3094d7cb58cebec7'
settings = ifc.geom.settings()
settings.set('use-world-coords', True)


def mesh_polygon(room):
    mesh = ifc.geom.create_shape(settings, room)
    vertices = shape.get_vertices(mesh.geometry)
    triangles = [geo.Polygon(vertices[t, :2]) for t in shape.get_faces(mesh.geometry)]
    return geo.union_all([t for t in triangles if t.area > 1e-10]), vertices[:, 2]


def inventory(model):
    return {'Ifc' + kind: len(model.by_type('Ifc' + kind)) for kind in
            ('BuildingStorey', 'Space', 'Wall', 'Door', 'Window', 'Stair', 'Slab', 'Beam', 'Column')}


def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the pinned Schependomlaan design IFC')
    model = ifc.open(str(path))
    scale = unit.calculate_unit_scale(model)
    rows = []
    for r in model.by_type('IfcSpace'):
        q = element.get_psets(r, qtos_only=True)['BaseQuantities']
        matrix = placement.get_local_placement(r.ObjectPlacement)
        z = round(matrix[2, 3] * scale * 1000)
        height = round(q['Height'] * scale * 1000)
        footprint = [a for a in r.Representation.Representations if a.RepresentationIdentifier == 'FootPrint']
        if footprint:
            rep, = footprint
            curves, = rep.Items
            line, = curves.Elements
            p = geo.Polygon([(matrix @ [*point.Coordinates, 0, 1])[:2] * scale for point in line.Points])
        else:
            p, _ = mesh_polygon(r)
        if p.geom_type != 'Polygon' or p.interiors or not p.is_valid:
            raise ValueError('Unsupported geometry ' + r.Name)
        snapped = geo.set_precision(p, 0.001).simplify(0.000001)
        points = [[round(x * 1000), round(y * 1000)] for x, y in snapped.exterior.coords[:-1]]
        rows.append(dict(id=r.GlobalId, name=r.Name, usage=r.LongName,
                         level=element.get_aggregate(r).Name, z=z, height=height,
                         method='FootPrint' if footprint else 'Body',
                         net=q['NetFloorArea'], projected=p.area, points=points))
    return rows, inventory(model)


def write_case(rows, dest, counts):
    lines = ['// @arqon 1', '// Schependomlaan · space footprints only. 5 mm wall outlines and default slabs are synthetic.',
             '// ROOT bv / Hendriks Bouw en Ontwikkeling · Stijn van Schaijk · CC BY 4.0',
             '// https://github.com/semantecture/DataSetSchependomlaan',
             '// https://creativecommons.org/licenses/by/4.0/', 'building Schependomlaan {']
    for i, z in enumerate(sorted(set(r['z'] for r in rows))):
        level = [r for r in rows if r['z'] == z]
        height, = set(r['height'] for r in level)
        lines.append(f'  floor L{i} {{ elevation {z} mm height {height} mm thickness 5 mm')
        for r in level:
            name = 'S' + str(rows.index(r) + 1).zfill(3)
            r['key'] = f'L{i}.{name}'
            points = ', '.join(f'({x} mm,{y} mm)' for x, y in r['points'])
            lines.append(f"    // {r['name']} · {r['usage']}")
            lines.append(f'    room {name} {{ boundary [{points}] }}')
        lines.append('  }')
    dest.mkdir()
    (dest / 'inventory.json').write_text(json.dumps(counts, indent=2) + '\n', encoding='utf8')
    (dest / 'schependomlaan.arq').write_text('\n'.join(lines + ['}', '']), encoding='utf8')
    data = dict(source=DIGEST, credit='ROOT bv / Hendriks Bouw en Ontwikkeling, Stijn van Schaijk. '
                'Space schedule derived from https://github.com/semantecture/DataSetSchependomlaan '
                'under https://creativecommons.org/licenses/by/4.0/', spaces=rows)
    (dest / 'spaces.json').write_text(json.dumps(data, indent=2) + '\n', encoding='utf8')


def verify(rows, exported):
    model = ifc.open(str(exported))
    spaces = model.by_type('IfcSpace')
    lookup = {s.Name: s for s in spaces}
    if model.schema != 'IFC4' or len(spaces) != len(rows) or set(lookup) != {r['key'] for r in rows}:
        raise ValueError('IFC4 space identity or count mismatch')
    checks = []
    for r in rows:
        p, z = mesh_polygon(lookup[r['key']])
        expected = geo.Polygon([(x / 1000, y / 1000) for x, y in r['points']])
        drift = p.symmetric_difference(expected).area
        delta = abs(p.area - r['net'])
        vertical = max(abs(z.min() - r['z']/1000), abs(z.max() - (r['z'] + r['height'])/1000))
        checks.append(dict(key=r['key'], area=p.area, netError=delta, footprintError=drift,
                           verticalError=float(vertical),
                           passed=bool(drift <= 1e-6 and vertical <= 1e-6 and delta <= 0.01)))
    print(json.dumps(dict(source=DIGEST, exported=hashlib.sha256(exported.read_bytes()).hexdigest(),
                          outputInventory=inventory(model), checks=checks), indent=2))
    if not all(c['passed'] for c in checks):
        raise SystemExit(2)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--verify', type=Path)
    args = parser.parse_args()
    records, counts = extract(args.source)
    write_case(records, args.destination, counts)
    if args.verify:
        verify(records, args.verify)
