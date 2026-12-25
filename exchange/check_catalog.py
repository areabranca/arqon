"""Measure IFC geometry before rounding and report the error for each host."""
from pathlib import Path
import hashlib
import json
import sys
import ifcopenshell as ifc
from construction import measure
from residential import DIGEST

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != DIGEST:
    raise ValueError('Wrong source IFC')
model = ifc.open(str(source))
catalog = json.loads(Path(__file__).with_name('authoring.json').read_text())
rows = []
for wall in catalog:
    host = model.by_guid(wall['guid'])
    if not host.is_a('IfcWall'):
        raise ValueError(host.GlobalId)
    for fill in wall['cuts']:
        if not model.by_guid(fill['guid']).is_a('Ifc' + fill['kind'].title()):
            raise ValueError(fill['guid'])
    volume = measure(host)
    rows.append(dict(guid=wall['guid'], sourceM3=volume, roundedM3=wall['volume'],
                     absoluteErrorM3=abs(wall['volume'] - volume)))
peak = max(row['absoluteErrorM3'] for row in rows)
print(json.dumps(dict(hosts=len(rows), maximumErrorM3=peak, rows=rows), indent=2))
if peak > .0003:
    raise ValueError('Reference volume discrepancy above 0.0003 m³')
