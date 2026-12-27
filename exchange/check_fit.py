"""Verify an opt-in junction proposal against the unadjusted IFC and the source."""
import json
import sys
from pathlib import Path
from check_storeys import ifc, measure, require

source, baseline, trial = map(Path, sys.argv[1:])
models = [ifc.open(str(p)) for p in (source, baseline / 'Profiles.ifc', trial / 'Profiles.ifc')]
ids = [{w.GlobalId for w in model.by_type('IfcWall')} for model in models]
require(ids[1] == ids[2] and ids[2] <= ids[0], 'Changed IFC wall identities')
changes = json.loads((trial / 'Adjustments.json').read_text())
for change in changes:
    a, b, c = [measure(model.by_guid(change['guid'])) for model in models]
    drift = max(abs(a[1]-c[1]).max(), abs(a[2]-c[2]).max()) * 1000
    require(drift <= 0.501, 'Outside rounding tolerance')
    require(abs(c[0]-b[0]-change['deltaM3']) < 1e-6, 'Volume delta mismatch')
    change.update(boundsMm=drift, sourceM3=a[0], beforeM3=b[0], afterM3=c[0])
print(json.dumps(dict(sourceIfcWalls=len(ids[0]), preserved=len(ids[2]), changes=changes), indent=2))
