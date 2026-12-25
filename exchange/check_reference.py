"""Check the RC.7 offline Studio conversion against the original IFC4."""
import hashlib
import json
import sys
from pathlib import Path

import ifcopenshell as ifc
from construction import measure, require, schema_check, wall_face


def check(folder):
    before, after = folder / 'Selective.ifc', folder / 'Edited.ifc'
    original = ifc.open(str(before))
    model = ifc.open(str(folder / 'Converted.ifc'))
    schema_check(model)
    wall, = model.by_type('IfcWall')
    window, = model.by_type('IfcWindow')
    opening, = model.by_type('IfcOpeningElement')
    require(not model.by_type('IfcDoor'), 'Unselected door exported')
    require(not model.by_type('IfcSpace'), 'Invented room')
    require(opening.VoidsElements[0].RelatingBuildingElement == wall and
            opening.HasFillings[0].RelatedBuildingElement == window, 'Lost host')
    old = original.by_guid(wall.GlobalId)
    require(old.HasOpenings[0].RelatedOpeningElement.HasFillings[0]
            .RelatedBuildingElement.GlobalId == window.GlobalId, 'Changed fill identity')
    a, lo, hi = wall_face(old, 0)
    b, left, right = wall_face(wall, 0)
    error = a.symmetric_difference(b).area
    volume = measure(wall)
    require(error < 1e-6 and abs(lo-left) + abs(hi-right) < 1e-6, 'World geometry changed')
    require(abs(volume-measure(old)) < 1e-6, 'Net volume changed')
    report = json.loads((folder / 'Revision.json').read_text())
    for key, path in [('before', before), ('after', after)]:
        require(report[key] == hashlib.sha256(path.read_bytes()).hexdigest(), key)
    ids = {wall.GlobalId, window.GlobalId}
    require(set(report['conflicts']) == set(report['changed']) == ids and
            report['unchanged'] == 2 and not report['removed'] and not report['added'],
            'Unexpected revision report')
    return dict(schema=model.schema, validatorIssues=0, globalIds=sorted(ids),
                netWallM3=volume, faceDifferenceM2=error, conflicts=2)


if __name__ == '__main__':
    print(json.dumps(check(Path(sys.argv[1])), indent=2))
