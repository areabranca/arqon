"""Reopen the authored Envelope.arq fixture and compare its meshes and schedule."""
import argparse
import json
from pathlib import Path
import shapely as geo
from check import check, require
from construction import measure
from residential import mesh_polygon


def compare(path, report):
    model, _ = check(path)
    require(report['balanced'] and not report['issues'], 'Unresolved report')
    counts = dict(IfcBuildingStorey=2, IfcSlab=4, IfcSpace=4, IfcWall=10,
                  IfcDoor=4, IfcWindow=4, IfcOpeningElement=10)
    for kind, count in counts.items():
        require(len(model.by_type(kind)) == count, kind)
    products = {p.Name: p for p in model.by_type('IfcProduct') if p.Representation}
    errors = {}

    def match(key, actual, expected):
        errors[key] = abs(float(actual) - expected)
        require(errors[key] <= 1e-6, f'{key} measured {actual}, expected {expected}')

    def take(key, kind):
        item = products.pop(key)
        require(item.is_a('Ifc'+kind), key)
        return item

    outlines = []
    totals = dict(slabM2=0., slabM3=0., roomM2=0., wallM3=0., openingM2=0.)
    for level in report['floors']:
        prefix = level['name'] + '.'
        plates = []
        for row in level['plates']:
            key = prefix + row['id']
            slab = take(key, 'Slab')
            polygon, z = mesh_polygon(slab)
            match(key+'.top', z.max(), level['elevation'])
            match(key+'.depth', z.max()-z.min(), row['thickness'])
            match(key+'.net', polygon.area, row['netM2'])
            match(key+'.volume', measure(slab), row['volumeM3'])
            totals['slabM2'] += polygon.area
            totals['slabM3'] += measure(slab)
            plates.append(geo.Polygon(polygon.exterior))
            for opening in slab.HasOpenings:
                take(opening.RelatedOpeningElement.Name, 'OpeningElement')
        outline = geo.union_all(plates)
        match(prefix+'gross', outline.area, level['grossM2'])
        outlines.append(outline)
        for room in level['rooms']:
            key = prefix + room['id']
            polygon, z = mesh_polygon(take(key, 'Space'))
            match(key+'.level', z.min(), level['elevation'])
            match(key+'.area', polygon.area, room['areaM2'])
            totals['roomM2'] += polygon.area
        hosts = []
        for row in level['walls']:
            key = prefix + row['id']
            wall = take(key, 'Wall')
            solid = measure(wall)
            match(key+'.volume', solid, row['volumeM3'])
            match(key+'.layers', solid, row['layeredM3'])
            totals['wallM3'] += solid
            polygon, z = mesh_polygon(wall)
            match(key+'.level', z.min(), level['elevation'])
            match(key+'.outside', polygon.difference(outline).area, 0)
            for other in hosts:
                match(key+'.join'+str(len(errors)), polygon.intersection(other).area, 0)
            hosts.append(polygon)
            for opening in row['openings']:
                name = prefix + opening['id']
                fill = take(name, opening['kind'].title())
                cut = take(name+'.void', 'OpeningElement')
                require(cut.VoidsElements[0].RelatingBuildingElement == wall, name)
                require(fill.FillsVoids[0].RelatingOpeningElement == cut, name)
                parts = fill.Representation.Representations[0].Items
                schedule, = [s for s in report['openingSchedule'] if s['id'] == name]
                count = (5 if schedule['family'] == 'single' else 7) if fill.is_a('IfcWindow') else (4 if schedule['family'] == 'single' else 5)
                require(len(parts) == count, name)
                match(name+'.fill', measure(fill), schedule['fillM3'])
                face = fill.OverallWidth * fill.OverallHeight
                match(name+'.area', face, opening['areaM2'])
                totals['openingM2'] += face
    require(not products, list(products))
    totals.update(grossM2=sum(p.area for p in outlines), footprintM2=geo.union_all(outlines).area)
    for name, value in totals.items():
        match(name, value, report[name])
    # Independent schedule from the two 8.25 x 5.25 m storeys and two 1 m² cuts.
    match('schedule.gross', totals['grossM2'], 2*8.25*5.25)
    match('schedule.slab', totals['slabM3'], 4.125*5.25*(.22+.24)+2*(4.125*5.25-1)*.18)
    match('schedule.wall', totals['wallM3'], 2*((26*3-2.2-3-3.9)*.25+(4.75*3-.9*2.1)*.12))
    print(json.dumps(dict(counts=counts, measured=totals, comparisons=len(errors),
                          maximumAbsoluteDelta=max(errors.values())), indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ifc', type=Path)
    parser.add_argument('report', type=Path)
    args = parser.parse_args()
    compare(args.ifc, json.loads(args.report.read_text()))
