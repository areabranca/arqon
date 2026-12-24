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


def topic(model, settings, target, output):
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
    issue.add_viewpoint_from_point_and_guids(centre, product.GlobalId)
    doc.save(output)
    with ZipFile(output) as archive:
        view, = [n for n in archive.namelist() if n.endswith('.bcfv')]
        xml = ElementTree.fromstring(archive.read(view))
        selected = xml.find('.//Selection/Component')
        require(selected is not None and selected.get('IfcGuid') == product.GlobalId,
                'BCF selection does not match the IFC element')
    print(f'{output.name}: {target} → {product.GlobalId}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    parser.add_argument('--issue', nargs=2, metavar=('ELEMENT', 'OUTPUT.bcfzip'))
    args = parser.parse_args()
    model, settings = check(args.model)
    if args.issue:
        topic(model, settings, args.issue[0], Path(args.issue[1]))
