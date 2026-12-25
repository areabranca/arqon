"""Reopen the two-host pilot before and after the reviewed window edit."""
from pathlib import Path
import hashlib
import json
import sys
import ifcopenshell as ifc
from check import check, require
from construction import measure, wall_face
from residential import DIGEST

pairs = [
    ('0UEcPQQZf2ruz21iN4LQvo', '2YXmX7u6r4yOOh$kIa$Gd6', 'IfcWindow', 0),
    ('1FGAmKk99819cnKcUMT2gL', '1DMKLKe45CzO6gemze$ha$', 'IfcDoor', 1),
]


def compare(source, folder):
    require(hashlib.sha256(source.read_bytes()).hexdigest() == DIGEST, 'Source mismatch')
    original = ifc.open(str(source))
    before, _ = check(folder/'Selective.ifc')
    after, _ = check(folder/'Edited.ifc')
    for model in [before, after]:
        for kind, count in [('IfcSpace', 100), ('IfcWall', 2), ('IfcDoor', 1),
                            ('IfcWindow', 1), ('IfcOpeningElement', 2)]:
            require(len(model.by_type(kind)) == count, kind)
    results = []
    for host, fill, kind, axis in pairs:
        require(original.by_guid(fill).is_a(kind), fill)
        original_wall = original.by_guid(host)
        a, b = before.by_guid(host), after.by_guid(host)
        for model in (before, after):
            product = model.by_guid(fill)
            require(product.is_a(kind), fill)
            relation, = product.FillsVoids
            void, = relation.RelatingOpeningElement.VoidsElements
            require(void.RelatingBuildingElement.GlobalId == host, 'Unexpected host')
        old, lo, hi = wall_face(original_wall, axis)
        new, left, right = wall_face(a, axis)
        require(max(abs(lo-left),abs(hi-right)) < 1e-6, 'World placement')
        require(old.symmetric_difference(new).area < 1e-6, 'Wall cut geometry')
        require(abs(measure(original_wall)-measure(a)) < 1e-6, 'Initial volume')
        delta = measure(b)-measure(a)
        expected = -.1*1.85*.214 if kind == 'IfcWindow' else 0
        require(abs(delta-expected) < 1e-6, 'Unexpected volume change')
        results.append(dict(host=host, fill=fill, sourceM3=measure(original_wall),
                            beforeM3=measure(a), afterM3=measure(b), deltaM3=delta))
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    compare(Path(sys.argv[1]), Path(sys.argv[2]))
