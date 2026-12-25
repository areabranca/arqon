"""Check the Envelope fixture in a headless FreeCAD 1.0 BIM document."""
import glob
import json
from pathlib import Path
import sys
import tempfile
import FreeCAD
import Part
import ifcopenshell
import ifcopenshell.geom as geom

sys.path.extend(glob.glob('/usr/share/freecad/Mod/*'))
from importers import importIFC


def load(path):
    # Bridge the two legacy 1.0 importer flags to IfcOpenShell 0.9.
    original = geom.settings

    class Settings(original):
        USE_BREP_DATA = 'legacy-brep'
        SEW_SHELLS = 'legacy-sew'

        def set(self, key, value):
            if key == self.USE_BREP_DATA and value:
                return super().set('iterator-output', ifcopenshell.ifcopenshell_wrapper.SERIALIZED)
            if key == self.SEW_SHELLS:
                return  # removed in 0.9, check closed valid solids below
            return super().set(key, value)

    doc = FreeCAD.newDocument()
    prefs = importIFC.importIFCHelper.getPreferences()
    prefs.update(MERGE_MODE_ARCH=1, MULTICORE=False)
    try:
        geom.settings = Settings
        importIFC.insert(str(path.resolve()), doc.Name, preferences=prefs)
    finally:
        geom.settings = original
    doc.recompute()
    return doc


def compare(doc, report):
    expected = {o['id']: o['fillM3'] for o in report['openingSchedule']}
    for f in report['floors']:
        for row in f['walls'] + f['plates']:
            expected[f['name']+'.'+row['id']] = row['volumeM3']
    rows = []
    for key, volume in expected.items():
        obj, = doc.getObjectsByLabel(key)
        shape = obj.Shape
        if not shape.isValid() or not shape.Solids or not all(s.isClosed() for s in shape.Solids):
            raise ValueError(f'Invalid geometry at {key}')
        measured = shape.Volume / 1e9
        if abs(measured-volume) > 1e-6:
            raise ValueError(f'{key} measured {measured}, expected {volume}')
        rows.append(dict(id=key, expectedM3=volume, freecadM3=measured))
    if len(rows) != 22:
        raise ValueError('Expected 22 products in Envelope.arq')
    return rows


if __name__ == '__main__':
    source = Path(sys.argv[1])
    schedule = json.loads(Path(sys.argv[2]).read_text())
    model = load(source)
    compare(model, schedule)
    with tempfile.TemporaryDirectory() as folder:
        saved = str(Path(folder)/'Envelope.FCStd')
        model.saveAs(saved)
        FreeCAD.closeDocument(model.Name)
        reopened = FreeCAD.openDocument(saved)
        reopened.recompute()
        rows = compare(reopened, schedule)
        FreeCAD.closeDocument(reopened.Name)
    print(json.dumps(dict(freecad=FreeCAD.Version()[:3], reopened=rows), indent=2))
