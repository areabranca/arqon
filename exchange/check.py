"""Check an Arqon IFC4 export and optionally create a BCF 2.1 review topic."""
import argparse
from pathlib import Path
import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.validate
from ifcopenshell.util import element, shape, unit, placement
from ifctester import ids


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check(path):
    model = ifcopenshell.open(str(path))
    require(model.schema == 'IFC4', 'Expected IFC4')
    log = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, log, express_rules=True)
    require(not log.statements, str(log.statements[:3]))
    require(unit.calculate_unit_scale(model) == 1, 'Expected metres')
    roots = model.by_type('IfcRoot')
    require(len({r.GlobalId for r in roots}) == len(roots), 'Duplicate GlobalId')
    spec = ids.open(str(Path(__file__).with_name('arqon.ids')))
    spec.validate(model)
    failed = [s.name for s in spec.specifications if not s.status]
    require(not failed, f'IDS checks failed: {failed}')
    settings = ifcopenshell.geom.settings()
    settings.set('use-world-coords', True)
    for level in model.by_type('IfcBuildingStorey'):
        world = placement.get_local_placement(level.ObjectPlacement)
        require(abs(world[2, 3] - level.Elevation) < 1e-6, level.Name)
    count = 0
    for p in model.by_type('IfcProduct'):
        if not p.Representation:
            continue
        mesh = ifcopenshell.geom.create_shape(settings, p)
        require(len(mesh.geometry.faces) > 0, f'Empty geometry at {p.Name}')
        count += 1
        props = element.get_psets(p).get('Arqon_Identity', {})
        if p.is_a('IfcWindow') or p.is_a('IfcDoor'):
            opening, = p.FillsVoids
            void, = opening.RelatingOpeningElement.VoidsElements
            host = void.RelatingBuildingElement
            require(host.is_a('IfcWall') and host.Name == props['Host'], p.Name)
            world = placement.get_local_placement(p.ObjectPlacement)
            axis = placement.get_local_placement(host.ObjectPlacement)
            expected = axis @ [props['Offset'], 0, props['Sill'], 1]
            require(max(abs(world[:, 3] - expected)) < 1e-6, p.Name)
        if p.is_a('IfcWall'):
            expected = props['Thickness'] * props['NetArea']
            actual = abs(shape.get_volume(mesh.geometry))
            require(abs(expected - actual) < 0.0001, f'{p.Name}: {actual} vs {expected} m3')
    print(f'{path.name}: IFC4, EXPRESS and IDS passed. {count} products meshed.')
    return model, settings


def coordination_point(host, service, settings):
    """Check Arqon's axis-aligned members in world coordinates after IFC import."""
    import numpy as np

    def bounds(product):
        mesh = ifcopenshell.geom.create_shape(settings, product)
        vertices = shape.get_vertices(mesh.geometry)
        return vertices.min(axis=0), vertices.max(axis=0)

    require(host.is_a() in ('IfcBeam', 'IfcColumn', 'IfcSlab') and
            element.get_psets(host).get('Arqon_Identity', {}).get('Discipline') == 'Structure',
            'First target must be structural')
    require(service.is_a() in ('IfcDuctSegment', 'IfcPipeSegment'), 'Expected a straight service')
    a, b = bounds(host)
    c, d = bounds(service)
    low, high = np.maximum(a, c), np.minimum(b, d)
    require(np.all(high - low > 1e-7), 'No intersection between the selected elements')
    if service.is_a('IfcPipeSegment'):
        solid, = service.Representation.Representations[0].Items
        along = np.argmax(np.abs(solid.Position.Axis.DirectionRatios))
        centre = (c + d) / 2
        distance = centre - np.clip(centre, a, b)
        distance[along] = 0
        require(np.linalg.norm(distance) < solid.SweptArea.Radius - 1e-7, 'Pipe clears structure')
    return (low + high) / 2


def topic(model, settings, target, output, service=None):
    from bcf.v2.bcfxml import BcfXml
    from zipfile import ZipFile
    from xml.etree import ElementTree
    require(not output.exists(), 'Choose a new BCF output path')
    product, = [p for p in model.by_type('IfcElement') if p.Name == target]
    mesh = ifcopenshell.geom.create_shape(settings, product)
    centre = shape.get_bbox_centroid(mesh.geometry)
    doc = BcfXml.create_new(model.by_type('IfcProject')[0].Name)
    issue = doc.add_topic('Review ' + target, 'Confirm dimensions and placement before coordination.',
                          'Arqon', 'Issue', 'Open')
    guids = [product.GlobalId]
    if service:
        run, = [p for p in model.by_type('IfcElement') if p.Name == service]
        centre = coordination_point(product, run, settings)
        issue.topic.title = f'{target} × {service}'
        issue.topic.description = 'Check the intersection and review an alternate service elevation.'
        issue.topic.assigned_to = element.get_psets(run)['Arqon_Identity']['Discipline']
        guids.append(run.GlobalId)
    issue.add_viewpoint_from_point_and_guids(centre, *guids)
    doc.save(output)
    with ZipFile(output) as archive:
        view, = [n for n in archive.namelist() if n.endswith('.bcfv')]
        xml = ElementTree.fromstring(archive.read(view))
        selected = xml.findall('.//Selection/Component')
        require({item.get('IfcGuid') for item in selected} == set(guids),
                'BCF selection does not match the IFC element')
    print(f'{output.name}: {target} → {product.GlobalId}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--clash', nargs=3, metavar=('STRUCTURE', 'SERVICE', 'OUTPUT.bcfzip'))
    group.add_argument('--issue', nargs=2, metavar=('ELEMENT', 'OUTPUT.bcfzip'))
    args = parser.parse_args()
    model, settings = check(args.model)
    if args.issue:
        topic(model, settings, args.issue[0], Path(args.issue[1]))
    if args.clash:
        try:
            topic(model, settings, args.clash[0], Path(args.clash[2]), args.clash[1])
        except ValueError as exc:
            raise SystemExit(str(exc)) from exc
