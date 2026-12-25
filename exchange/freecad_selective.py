"""Save and reopen the two IFC pilot revisions with the RC.5 FreeCAD adapter."""
from pathlib import Path
import tempfile
import json
import sys
from freecad_check import FreeCAD, load

folder = Path(sys.argv[1])
results = {}
for name in ['Selective', 'Edited']:
    doc = load(folder / (name + '.ifc'))
    with tempfile.TemporaryDirectory() as work:
        saved = str(Path(work) / (name + '.FCStd'))
        doc.saveAs(saved)
        FreeCAD.closeDocument(doc.Name)
        model = FreeCAD.openDocument(saved)
        model.recompute()
        quantities = {}
        for obj in model.Objects:
            if not obj.Label.startswith('L0.Ifc'):
                continue
            if not obj.Shape.isValid() or not obj.Shape.Solids or not all(
                solid.isClosed() for solid in obj.Shape.Solids
            ):
                raise ValueError(obj.Label)
            quantities[obj.Label] = obj.Shape.Volume / 1e9
        if len(quantities) != 4:
            raise ValueError('Expected two walls and two fills')
        results[name] = quantities
        FreeCAD.closeDocument(model.Name)
for host, expected in [('L0.Ifc0UEcPQQZf2ruz21iN4LQvo', -.03959),
                       ('L0.Ifc1FGAmKk99819cnKcUMT2gL', 0.)]:
    delta = results['Edited'][host] - results['Selective'][host]
    if abs(delta-expected) > .000001:
        raise ValueError(host)
print(json.dumps(results, indent=2))
