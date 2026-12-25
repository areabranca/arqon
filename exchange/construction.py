"""Measure the RC.3 IFC fixtures independently using IfcOpenShell geometry."""
import argparse
import hashlib
import json
from pathlib import Path

import ifcopenshell as ifc
import ifcopenshell.geom
import ifcopenshell.validate
from ifcopenshell.util import shape, element
import shapely as geo
from residential import DIGEST, mesh_polygon, settings


def require(condition, message):
    if not condition:
        raise ValueError(message)


def measure(entity):
    obj = ifcopenshell.geom.create_shape(settings, entity)
    return abs(shape.get_volume(obj.geometry))


def physical(model):
    walls = model.by_type('IfcWall')
    require(len(walls) == 5, 'Expected five wall hosts')
    require(len(model.by_type('IfcDoor')) == len(model.by_type('IfcWindow')) == 2, 'Fill count')
    volumes = {}
    footprints = []
    for wall in walls:
        material = element.get_material(wall)
        layers = material.ForLayerSet.MaterialLayers
        thickness = sum(layer.LayerThickness for layer in layers)
        props = element.get_psets(wall)['Arqon_Identity']
        require(abs(thickness - props['Thickness']) < 1e-8, 'Assembly thickness')
        volumes[wall.Name] = measure(wall)
        require(abs(volumes[wall.Name] - thickness * props['NetArea']) < 1e-6, 'Wall volume')
        polygon, _ = mesh_polygon(wall)
        for previous in footprints:
            require(previous.intersection(polygon).area < 1e-8, 'Wall penetration')
        footprints.append(polygon)
    require(abs(sum(volumes.values()) - 18.7082) < 1e-6, 'Net wall volume')
    slab, = model.by_type('IfcSlab')
    require(abs(measure(slab) - 42.3125 * .22) < 1e-6, 'Physical slab volume')
    return dict(wallVolumesM3=volumes, totalWallM3=sum(volumes.values()), slabM3=measure(slab))


def schema_check(model):
    require(model.schema == 'IFC4', 'Expected IFC4')
    log = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, log, express_rules=True)
    require(not log.statements, str(log.statements[:3]))


def wall_face(wall, direction):
    mesh = ifcopenshell.geom.create_shape(settings, wall)
    vertices = shape.get_vertices(mesh.geometry)
    triangles = [geo.Polygon(vertices[t][:, [direction, 2]]) for t in shape.get_faces(mesh.geometry)]
    lateral = vertices[:, 1-direction]
    return (geo.union_all([t for t in triangles if t.area > 1e-10]),
            float(lateral.min()), float(lateral.max()))


def hosts(source, exported):
    schema_check(exported)
    refs = [
        ('0UEcPQQZf2ruz21iN4LQvo', 'Ground.Inner', 0, 'IfcWindow'),
        ('1FGAmKk99819cnKcUMT2gL', 'Ground.Divider', 1, 'IfcDoor'),
    ]
    walls = exported.by_type('IfcWall')
    require(len(walls) == len(refs), 'Expected two measured walls')
    report = []
    for guid, key, axis, kind in refs:
        original = source.by_guid(guid)
        target, = [w for w in walls if w.Name == key]
        opening, = target.HasOpenings
        fill, = opening.RelatedOpeningElement.HasFillings
        require(fill.RelatedBuildingElement.is_a(kind), 'Wrong fill type')
        a, lo, hi = wall_face(original, axis)
        b, start, end = wall_face(target, axis)
        drift = a.symmetric_difference(b).area
        require(max(abs(lo-start), abs(hi-end)) < 1e-6, 'Wall face alignment')
        require(drift < 1e-6, 'Wall elevation mismatch')
        require(abs(measure(original)-measure(target)) < 1e-6, 'Wall volume')
        report.append(dict(source=guid, target=key, proxy=kind, sourceM3=measure(original),
                           outputM3=measure(target), elevationDifferenceM2=drift))
    return report


def panel(source, exported):
    original = source.by_guid('3kQNZLqVfDcRRvBkM1IMS9')
    target, = exported.by_type('IfcSlab')
    require(len(original.HasOpenings) == len(target.HasOpenings) == 1, 'Expected one slab void')
    schema_check(exported)
    a, az = mesh_polygon(original)
    b, bz = mesh_polygon(target)
    require(len(a.interiors) == len(b.interiors) == 1, 'Through opening missing')
    require(a.hausdorff_distance(b) <= .001, 'Outline drift exceeds one millimetre')
    require(geo.Polygon(a.interiors[0]).hausdorff_distance(geo.Polygon(b.interiors[0])) <= .001,
            'Opening drift exceeds one millimetre')
    require(max(abs(az.min()-bz.min()), abs(az.max()-bz.max())) <= 1e-6, 'Slab levels')
    require(abs(measure(original)-measure(target)) <= .00001, 'Slab volume')
    return dict(source=original.GlobalId, sourceNetM2=a.area, outputNetM2=b.area,
                symmetricDifferenceM2=a.symmetric_difference(b).area,
                sourceM3=measure(original), outputM3=measure(target),
                voidOffsetMm=1000 * a.hausdorff_distance(b))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    require(hashlib.sha256(args.source.read_bytes()).hexdigest() == DIGEST, 'Wrong design IFC')
    results = physical(ifc.open(str(args.directory / 'Physical.ifc')))
    original = ifc.open(str(args.source))
    results['hosts'] = hosts(original, ifc.open(str(args.directory / 'Hosts.ifc')))
    results['panel'] = panel(original, ifc.open(str(args.directory / 'Panel.ifc')))
    print(json.dumps(results, indent=2))
