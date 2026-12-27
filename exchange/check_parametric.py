"""Compare the compiled patio with independent IFC body measurements."""
import sys
import json
from pathlib import Path
from check_storeys import ifc, measure, require, schema_check

folder = Path(sys.argv[1])
results = {}
for variant in ['hip', 'cross', 'revised']:
    model = ifc.open(str(folder / (variant+'.ifc')))
    schema_check(model)
    data = json.loads((folder / (variant+'.json')).read_text())
    components = {item.Name: item for item in model.by_type('IfcElement')}
    volumes = {}
    for row in data['schedule']:
        key = row['key']
        v = measure(components[key])[0]
        require(abs(v-row['volumeM3']) < 1e-6, 'Volume drift '+key)
        volumes[key] = v
    pipes = model.by_type('IfcPipeSegment')
    require(len(pipes) == (0 if variant == 'cross' else 8), 'Drainage count')
    lengths = {'gutter': 0., 'downpipe': 0.}
    for pipe in pipes:
        volume, low, high = measure(pipe)
        require(volume > 0, 'Empty drainage segment')
        lengths['gutter' if pipe.PredefinedType == 'GUTTER' else 'downpipe'] += max(high-low)
    for row in data['drainage']:
        require(abs(lengths[row['item']]-row['quantity']) < 1e-6, 'Length drift')
    join, = model.by_type('IfcRelConnectsElements')
    require(join.RelatingElement.Name == 'Ground.Front' and
            join.RelatedElement.Name == 'Ground.Divider', 'Incorrect join')
    results[variant] = dict(volumes=volumes, drainage=lengths)
require(results['revised']['volumes']['Ground.Front'] < results['hip']['volumes']['Ground.Front'], 'Trim did not update')
print(json.dumps(results, indent=2))
