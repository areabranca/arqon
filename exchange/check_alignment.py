"""Reopen the RC.8 pilot and compare world coordinates with the original IFCs."""
import json
import sys
from pathlib import Path

import ifcopenshell as ifc
from ifcopenshell.util import shape
from construction import schema_check, require, measure, settings


def vertices(element, transform=False):
    mesh = ifc.geom.create_shape(settings, element)
    result = set()
    for x, y, z in shape.get_vertices(mesh.geometry):
        if transform:
            x, y, z = 15 - y, 2 + x, .45 + z
        result.add(tuple(round(v, 6) for v in (x, y, z)))
    return result


def compare(folder, original, exported):
    source = ifc.open(str(folder / (original + '.ifc')))
    result = ifc.open(str(folder / (exported + '.ifc')))
    schema_check(result)
    volumes = {}
    for kind in ['IfcWall', 'IfcDoor', 'IfcWindow']:
        rows = result.by_type(kind)
        require(len(rows) == (2 if kind == 'IfcWall' else 1), kind)
        for obj in rows:
            old = source.by_guid(obj.GlobalId)
            require(old.is_a(kind), 'Product type changed')
            require(vertices(old, True) == vertices(obj), 'World vertex difference ' + obj.GlobalId)
            if kind == 'IfcWall':
                require(abs(measure(old)-measure(obj)) < 1e-6, 'Volume drift')
                volumes[obj.GlobalId] = round(measure(obj), 8)
                fill = obj.HasOpenings[0].RelatedOpeningElement.HasFillings[0].RelatedBuildingElement
                prior = old.HasOpenings[0].RelatedOpeningElement.HasFillings[0].RelatedBuildingElement
                require(fill.GlobalId == prior.GlobalId, 'Changed fill association')
    return volumes


def check(folder):
    before = compare(folder, 'Selective', 'Aligned')
    after = compare(folder, 'Edited', 'Resolved')
    require((folder/'Aligned.arq').read_bytes() == (folder/'Undo.arq').read_bytes(), 'Undo')
    local = (folder/'Kept.arq').read_text().split('// @ifcReference')[0]
    require(local == (folder/'Aligned.arq').read_text().split('// @ifcReference')[0], 'Keep local')
    report = json.loads((folder/'Resolution.json').read_text())
    require(len(report['conflicts']) == 2 and list(report['choices'].values()) == ['use'], 'Choice')
    require(sum(before[k] != after[k] for k in before) == 1, 'Expected one revised host')
    clearance = ifc.open(str(folder/'Clearance.ifc'))
    schema_check(clearance)
    wall, = clearance.by_type('IfcWall')
    require(wall.GlobalId == '2SU_$70IL9dP1iVpfoyafy', 'Unexpected clearance example')
    require(min(v[2] for v in vertices(wall)) == -.09, 'Base moved')
    return dict(alignedM3=before, resolvedM3=after, worldVerticesMatched=True,
                schemaIssues=0, undoRestored=True, keptLocal=True, clearanceBaseM=-.09)


if __name__ == '__main__':
    print(json.dumps(check(Path(sys.argv[1])), indent=2))
