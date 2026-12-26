import sys,json
from pathlib import Path
from check_storeys import measure, ifc, require, element, schema_check

folder=Path(sys.argv[1])
for stem in ['Connections','Roofs']:
    model=ifc.open(str(folder/(stem+'.ifc')))
    schema_check(model)
    if stem=="Connections":
        link, = model.by_type("IfcRelConnectsElements")
        require(link.RelatingElement.Name=="Ground.Entrance" and link.RelatedElement.Name=="Ground.Partition", "Wall join")
    rows=json.loads((folder/(stem+'.json')).read_text())['schedule']
    for row in rows:
        item=next(w for w in model.by_type('IfcElement') if w.Name==row['key'])
        v=measure(item)[0]
        print(item.Name, v, row['volumeM3'])
        require(abs(v-row['volumeM3'])<1e-6,'Volume mismatch')
    if stem=='Connections':
        fills=model.by_type('IfcDoor')+model.by_type('IfcWindow')
        require(len(fills)==6 and len(model.by_type('IfcBeam'))==6,'Counts')
        for fill in fills:
            hole, = fill.FillsVoids
            relation, = hole.RelatingOpeningElement.VoidsElements
            require(relation.RelatingBuildingElement.Name==fill.Name.rsplit('.',1)[0],'Host')
            beam=next(b for b in model.by_type('IfcBeam') if b.Name==fill.Name+'.lintel')
            require(beam.PredefinedType=='LINTEL' and measure(beam)[0]>0,'Lintel')
            require(measure(fill)[0]>0,'Fill')
            print(fill.Name, relation.RelatingBuildingElement.Name, beam.Name)
