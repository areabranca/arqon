"""Fixture producer. Replace coordinates with checked world-space metres from Blender."""
import json

row = dict(id="South", kind="wall", floor="Ground", externalId="South-1",
           elevation=0, floorHeight=3.048, min=[0, -0.127, 0], max=[6.096, 0.127, 2.54])
print(json.dumps(dict(version=1, application="Blender", building="Test", unit="m", elements=[row])))
