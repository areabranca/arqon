"""Compare the tessellated workshop and layer schedule with IfcOpenShell."""
import json
import sys
from pathlib import Path
from check_storeys import measure, ifc, require, element, schema_check

folder = Path(sys.argv[1])
model = ifc.open(str(folder / 'Detailing.ifc'))
schema_check(model)
data = json.loads((folder / 'Detailing.json').read_text())
measured = {}
for row in data['forms']:
    key = row['key']
    item = next(w for w in model.by_type('IfcElement') if w.Name == key)
    volume = measure(item)[0]
    require(abs(volume-row['volumeM3']) < 1e-6, 'Volume mismatch ' + key)
    measured[key] = volume
    if row['role'] == 'wall':
        layers = element.get_material(item).MaterialLayers
        rows = [r for r in data['materials'] if r['floor']+'.'+r['source'] == key]
        require(len(layers) == len(rows), 'Layer count mismatch')
        for layer, r in zip(layers, rows):
            require(layer.Material.Name == r['material'], 'Layer material mismatch')
            require(abs(layer.LayerThickness*r['area']-r['volume']) < 1e-6, 'Layer thickness mismatch')
        require(abs(sum(r['volume'] for r in rows)-volume) < 1e-6, 'Layer volume mismatch')
print(json.dumps(measured, indent=2))
