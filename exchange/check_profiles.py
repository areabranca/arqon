"""Independently compare profile solids against the public architectural pilot."""
import json
import sys
from pathlib import Path
from check_storeys import measure, ifc, require, element, schema_check

source, folder = map(Path, sys.argv[1:])
original = ifc.open(str(source))
model = ifc.open(str(folder / 'Profiles.ifc'))
schema_check(model)
rows = json.loads((folder / 'Profiles.json').read_text())
results = []
for row in rows:
    a, b = [m.by_guid(row['guid']) for m in (original, model)]
    require(a.is_a('IfcWall') and b.is_a('IfcWall'), 'Different type')
    require(element.get_container(b).Name == row['floor'], 'Different storey')
    before, lo, hi = measure(a)
    after, low, high = measure(b)
    require(abs(after - row['volume']) < 1e-6, 'Volume mismatch')
    drift = max(abs(low-lo).max(), abs(high-hi).max()) * 1000
    require(drift <= 0.501, 'Outside rounding tolerance')
    results.append(dict(guid=row['guid'], originalM3=before, exportM3=after, boundsMm=drift))
pavilion = ifc.open(str(folder / 'Pavilion.ifc'))
schema_check(pavilion)
forms = {}
for row in json.loads((folder / 'Volumes.json').read_text()):
    item = next(w for w in pavilion.by_type('IfcElement') if w.Name == row['key'])
    volume = measure(item)[0]
    require(abs(volume-row['volumeM3']) < 1e-6, 'Pavilion quantity mismatch')
    forms[row['key']] = volume
print(json.dumps(dict(pavilion=forms, count=len(results),
                      maxBoundsMm=max(r['boundsMm'] for r in results),
                      maxDeltaM3=max(abs(r['originalM3']-r['exportM3']) for r in results),
                      walls=results), indent=2))
