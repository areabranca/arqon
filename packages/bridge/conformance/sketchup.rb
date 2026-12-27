# Fixture in SketchUp's native inches.
require 'json'
wall = {id: 'South', kind: 'wall', floor: 'Ground', externalId: 'South-1',
        elevation: 0, floorHeight: 120, min: [0, -5, 0], max: [240, 5, 100]}
puts JSON.generate(version: 1, application: 'SketchUp', building: 'Test', unit: 'in', elements: [wall])
