"""Reconcile Arqon insulation solids and section profiles against a trusted manifest."""
import json
import xml.etree.ElementTree as ET
import sys
from pathlib import Path
from math import isclose, dist
import ezdxf
import ifcopenshell as ifc
import ifcopenshell.geom as geom
import ifcopenshell.util.element as element
import ifcopenshell.util.shape as shape


def check(ok, label):
    if not ok:
        raise ValueError(label)


def equal(x, y):
    return isclose(x, y, abs_tol=1e-8, rel_tol=1e-8)


def compare_cad(path, parts):
    drawing = ezdxf.readfile(path)
    check(drawing.units == 4 and not drawing.audit().errors, f"{path}: invalid or not mm")
    items = [e for e in drawing.modelspace() if e.dxf.layer.upper().startswith("ARQ_")]
    check(len(items) == len(parts), f"{path}: unexpected ARQ_ count")
    for p in parts:
        name = f"{path}: {p['id']}"
        hits = [e for e in items if e.dxf.layer.upper() == p['layer'].upper()]
        check(len(hits) == 1, name + " layer")
        e = hits[0]
        check(e.dxftype() == 'LWPOLYLINE' and e.closed and len(e) == 4 and
              not e.has_arc and not e.has_width, name + " expected closed rectangle")
        axis = p['section']['axis']
        u, v = axis.lower()
        x, y = p[u]*1000, p[v]*1000
        w = p['depth' if u == 'y' else 'width']*1000
        h = p['height' if v == 'z' else 'depth']*1000
        corners = [(x,y,0), (x+w,y,0), (x+w,y+h,0), (x,y+h,0)]
        actual = list(e.vertices_in_wcs())
        check(any(all(dist(actual[i], corners[(k+i*s) % 4]) <= 0.01 for i in range(4))
                  for k in range(4) for s in (-1, 1)), name + " profile outside 0.01 mm")


def compare_section(path, profiles):
    drawing = ezdxf.readfile(path)
    check(drawing.units == 4 and not drawing.audit().errors, f"{path}: invalid or not mm")
    items = [e for e in drawing.modelspace() if e.dxf.layer.upper().startswith("SEC_")]
    check(len(items) == len(profiles), f"{path}: SEC_ count")
    for p in profiles:
        x, y, w, h = (p[k] for k in ('x', 'y', 'w', 'h'))
        corners = [(x,y,0), (x+w,y,0), (x+w,y+h,0), (x,y+h,0)]
        if 'polygon' in p:
            corners = [(a,b,0) for a,b in p['polygon']]
        n = len(corners)
        for idx, e in enumerate(items):
            if e.dxf.layer.upper() != p['layer']:
                continue
            check(e.dxftype() == 'LWPOLYLINE' and e.closed and len(e) == n and
                  not e.has_arc and not e.has_width, f"{path}: invalid profile")
            actual = list(e.vertices_in_wcs())
            if any(all(dist(actual[i], corners[(k+i*s) % n]) <= 0.01 for i in range(n))
                   for k in range(n) for s in (-1, 1)):
                items.pop(idx)
                break
        else:
            raise ValueError(f"{path}: mismatch {p['layer']} at {x},{y}")


def check_sheet(path, profiles, scale):
    root = ET.parse(path).getroot()
    check(root.get('width') == '420mm' and root.get('height') == '297mm'
          and root.get('viewBox') == '0 0 420 297', f"{path}: A3")
    boxes = [r for r in root.iter() if r.find('{*}title') is not None]
    check(len(boxes) == len(profiles), f"{path}: profile count")
    for r, p in zip(boxes, profiles):
        if 'polygon' in p:
            check(r.tag.endswith('polygon'), f"{path}: polygon required")
            actual = [tuple(map(float, s.split(','))) for s in r.get('points').split()]
            expected = [(140+x/scale, 144-y/scale) for x,y in p['polygon']]
            check(len(actual) == len(expected) and all(dist(a,b)<1e-6 for a,b in zip(actual,expected)),
                  f"{path}: polygon position")
            continue
        expected = [140+p['x']/scale, 144-(p['y']+p['h'])/scale, p['w']/scale, p['h']/scale]
        check(all(equal(float(r.get(k)), v) for k,v in zip(('x','y','width','height'), expected)),
              f"{path}: incorrect placement or scale")


def validate(folder, office):
    manifest = json.loads((folder/'manifest.json').read_text())
    model = ifc.open(str(folder/'model.ifc'))
    solids = [p for p in model.by_type('IfcCovering') if p.PredefinedType == 'INSULATION']
    parts = [p for d in manifest['details'] for p in d['parts']]
    sections = manifest.get('sections', [])
    runs = manifest.get('membranes', {}).get('runs', [])
    check(parts or runs or manifest.get('catchments') or manifest.get('siteWalls') or sections, 'empty exchange')
    check(len(solids) == len(parts) == len(set(p['guid'] for p in parts)), 'IFC count')
    for i, d in enumerate(sections, 1):
        stem = f'S{i:03}'
        filename = stem+'.dxf'
        compare_section(folder/filename, d['profiles'])
        for scale in (5,10):
            check_sheet(folder/f'{stem}-1-{scale}.svg', d['profiles'], scale)
        if office:
            check(not (office/filename).samefile(folder/filename), 'Supply separate office files')
            compare_section(office/filename, d['profiles'])
    settings = geom.settings()
    settings.set(settings.USE_WORLD_COORDS, True)
    for wall in manifest.get('masonry', []):
        spec = wall['spec']
        tag = spec['host'].replace('/', '.')
        item, = [e for e in model.by_type('IfcWall') if e.Tag == tag]
        mesh = geom.create_shape(settings, item)
        measured = shape.get_volume(mesh.geometry)
        expected = sum(l['volumeM3'] for l in wall['layers'] if l['kind'] != 'air')
        check(equal(measured, expected), f'{tag}: IFC volume {measured} vs {expected}')
        for name in spec['frame']:
            key = tag.split('.')[0] + '.' + name
            check(any(e.Tag == key for e in model.by_type('IfcElement')), f'missing {key}')
    elements = {e.Tag:e for e in model.by_type('IfcElement')}
    lights = manifest.get('skylights', [])
    gross = geom.settings()
    gross.set(gross.DISABLE_OPENING_SUBTRACTIONS, True)
    def measured(item, opts):
        rep = geom.create_shape(opts,item)
        return shape.get_volume(rep.geometry)
    for run in manifest.get('siteWalls', []):
        name = run['spec']['id']
        total = 0
        for i, piece in enumerate(run['pieces']):
            tag = f"SiteWall/{name}/{piece['role']}/{i}"
            volume = measured(elements[tag], settings)
            check(equal(volume, piece['volume']), f'{tag}: IFC volume {volume}')
            if piece['role'] == 'footing':
                total += volume
            if piece['role'] != 'gate':
                for gate in run['spec'].get('gates', []):
                    check(piece['b'] <= gate['at'] + 1e-6 or piece['a'] >= gate['at'] + gate['width'] - 1e-6, tag + ' inside gate')
        check(equal(total, run['footingM3']), name + ' footing')
        for view in ('section', 'elevation'):
            drawing = ezdxf.readfile(folder / f'Boundary-{name}-{view}.dxf')
            check(drawing.units == 4 and not drawing.audit().errors, name + ' DXF audit')
            entities = [e for e in drawing.modelspace() if e.dxf.layer != 'SITE_GRADE']
            check(entities and (view == 'section' or len(entities) == len(run['pieces'])), name + ' DXF geometry')
    removed = {}
    for light in lights:
        spec = light['spec']
        tag = 'Skylight/' + spec['id']
        area = spec['width'] * spec['length'] / 1e6
        check(equal(area,light['planM2']), tag+' area')
        hosts = [(light['host'],'/void',light['depth'] or light['slab'])]
        if light['depth'] and light['room']:
            hosts.append((light['floor']+'.'+light['room']+'.roof','/shaft',light['slab']))
        for key,suffix,depth in hosts:
            hole = elements[tag+suffix]
            check(hole.VoidsElements[0].RelatingBuildingElement == elements[key], tag+' host')
            removed[key] = removed.get(key,0) + area*depth
            if suffix=='/shaft' or spec.get('open'):
                check(not hole.HasFillings,tag+' empty')
            else:
                window = hole.HasFillings[0].RelatedBuildingElement
                check(window==elements[tag] and window.PredefinedType=='SKYLIGHT',tag+' glazing')
                check(equal(window.OverallWidth,spec['width']/1000),tag+' width')
        for shaft in ('shaftWall','shaftInsulation'):
            if not any(p['kind']==shaft for p in light['parts']):
                continue
            rep = geom.create_shape(settings,elements[tag+'/'+shaft])
            verts = shape.get_vertices(rep.geometry)
            base = element.get_container(elements[tag+'/'+shaft]).Elevation
            ceiling = elements[light['floor']+'.'+light['room']+'.roof']
            slab_rep = geom.create_shape(settings,ceiling)
            slab_top = max(shape.get_vertices(slab_rep.geometry)[:,2])
            for x,y,z in verts:
                underside = base + light['top'] + x*light['dx'] + y*light['dy'] - light['depth']
                check(equal(z,slab_top) or equal(z,underside),tag+' shaft termination')
            check(equal(min(verts[:,2]),slab_top) and max(verts[:,2])>slab_top,tag+' shaft height')
        for part in ('curb','insulation','upstand','apron'):
            check(measured(elements[tag+'/'+part],settings)>0,tag+' '+part)
    for key,amount in removed.items():
        host = elements[key]
        check(equal(measured(host,gross)-measured(host,settings),amount),key+' net cut')
    for row in manifest.get('frameJunctions', []):
        floor = row['host'].split('/')[0] + '.'
        for opening in row['openings']:
            tag = floor + opening['id']
            fill = elements[tag]
            props = element.get_psets(fill)['Arqon_Identity']
            sill = opening['sill']
            if sill:
                item = elements[floor + sill['id']]
                mesh = geom.create_shape(settings, item)
                expected = sill['widthMm'] * sill['depthMm'] * sill['thicknessMm'] / 1e9
                drain = (opening.get('placement') or {}).get('drainage')
                if drain:
                    run = drain['overhangMm'] + opening['placement']['stopMm']
                    expected -= sill['widthMm'] * run**2 * drain['slopePct'] / 2e11
                check(equal(shape.get_volume(mesh.geometry), expected), tag+' sill volume')
            placement = opening.get('placement')
            if placement:
                def limits(e):
                    mesh = geom.create_shape(settings, e)
                    points = shape.get_vertices(mesh.geometry)
                    return points.min(axis=0), points.max(axis=0)
                side = placement['side']
                k = 1 if side in ('north','south') else 0
                low,high = limits(elements[row['host'].replace('/','.')])
                a,b = limits(fill)
                near,far = a[k]-low[k],high[k]-b[k]
                if side in ('north','east'):
                    near,far = far,near
                check(equal(near,placement['outerMm']/1000),tag+' exterior setback')
                check(equal(far,placement['innerMm']/1000),tag+' interior setback')
                check(equal(b[k]-a[k],placement['spec']['depthMm']/1000),tag+' depth')
                for shade in placement.get('shutters', []):
                    if 'travelMm' not in shade:
                        continue
                    item = elements[floor+shade['id']]
                    mesh = geom.create_shape(settings, item)
                    points = shape.get_vertices(mesh.geometry)
                    expected = shade['boxWidthMm'] * shade.get('coreDepthMm',shade['boxDepthMm']) * (shade['boxHeightMm']-(shade.get('lining') or {}).get('hatch',0))
                    expected += shade['widthMm'] * 20 * shade['dropMm']
                    check(equal(shape.get_volume(mesh.geometry), expected/1e9), tag+' shutter volume')
                    # With a fully retracted curtain the casing starts above the separate hatch.
                    hatch = (shade.get('lining') or {}).get('hatch',0)
                    bottom = -shade['dropMm'] if shade['dropMm'] else hatch
                    check(equal(points[:,2].min()-b[2],bottom/1000),tag+' curtain travel')
                    if shade.get('lining'):
                        depths = high[k]-points[:,k] if side in ('north','east') else points[:,k]-low[k]
                        for mask, start, span in [
                            (points[:,2] > b[2]+1e-6, shade['lining']['skin']+shade['lining']['front'],shade['coreDepthMm']),
                            (points[:,2] < b[2]-1e-6, shade['startMm'],20)
                        ]:
                            if not mask.any():
                                check(not shade['dropMm'], tag+' missing curtain')
                                continue
                            check(equal(depths[mask].min(),start/1000) and equal(depths[mask].max(),(start+span)/1000),tag+' depth position')
                    check(equal(points[:,2].max()-b[2],shade['boxHeightMm']/1000),tag+' box height')
                if placement.get('drainage'):
                    key = floor+sill['id']
                    d = placement['drainage']
                    def fall(name):
                        mesh = geom.create_shape(settings,elements[key+name])
                        points = shape.get_vertices(mesh.geometry)
                        outside = (max if side in ('north','east') else min)(points[:,k])
                        edge = max(pt[2] for pt in points if equal(pt[k],outside))
                        return 1000*(points[:,2].max()-edge)
                    check(equal(fall(''),d['stoneFallMm']), tag+' stone fall')
                    check(equal(fall('.tray'),d['projectedFallMm']),tag+' tray fall')
                    check(equal(limits(elements[key+'.drip'])[0][2],a[2]-(d['projectedFallMm']+placement['spec']['dripMm'])/1000),tag+' drip level')
                    for end in ('start','end'):
                        if d['endDamMm']:
                            dam = key+'.'+end+'-dam'
                            check(equal(limits(elements[dam])[1][2]-limits(elements[key+'.tray'])[1][2],d['endDamMm']/1000),tag+' end dam')
                            check(equal(fall('.'+end+'-dam'),d['projectedFallMm']),tag+' end slope')
                for i,piece in enumerate(placement['pieces']):
                    key = f"{tag}.{piece['kind']}.{i}"
                    mesh = geom.create_shape(settings, elements[key])
                    vol = piece['width']*piece['height']*piece['depth']/1e9
                    check(equal(shape.get_volume(mesh.geometry),vol),key+' volume')
                    u,v = limits(elements[key])
                    pos = high[k]-v[k] if side in ('north','east') else u[k]-low[k]
                    check(equal(pos,piece['y']/1000),key+' face distance')
            rule = opening['lintel']
            if not rule:
                continue
            beam = elements[floor + rule['beam']]
            check(beam.is_a('IfcBeam') and beam.PredefinedType=='LINTEL',tag+' lintel')
            check(props['Lintel']==rule['beam'],tag+' link')
            # Compare world extents of the physical frame and lintel independently.
            def bounds(e):
                mesh = geom.create_shape(settings, e)
                points = shape.get_vertices(mesh.geometry)
                return points.min(axis=0), points.max(axis=0)
            a,b = bounds(fill)
            c,d = bounds(beam)
            k = 0 if b[0]-a[0] > b[1]-a[1] else 1
            head = bounds(elements[floor+rule['recess']])[1][2] if rule.get('recess') else b[2]
            check(equal(c[2]-head,rule['gapMm']/1000),tag+' head gap')
            # Projection lengths in the schedule are clipped to the wall endpoints.
            lo,hi = bounds(elements[row['host'].replace('/','.')])
            check(equal(a[k]-max(c[k],lo[k]),rule['startMm']/1000),tag+' start projection')
            check(equal(min(d[k],hi[k])-b[k],rule['endMm']/1000),tag+' end projection')
    membranes = [p for p in model.by_type('IfcCovering') if p.PredefinedType == 'MEMBRANE']
    by_tag = {p.Tag: p for p in membranes}
    check(len(by_tag) == len(membranes) == len({p.GlobalId for p in membranes}), 'duplicate membrane')
    total = 0
    for run in runs:
        area = 0
        thickness = run['mm']/1000
        for p in run['pieces']:
            tag = f"Membrane/{run['id']}/{p['strip']}/{p['segment']}"
            item = by_tag.pop(tag, None)
            check(item is not None, tag + ' missing')
            check(element.get_container(item).Name == run['floor'], tag + ' storey')
            check(element.get_material(item).Name == run['material'], tag + ' material')
            props = element.get_psets(item)['Arqon_Identity']
            check(props['Run'] == run['id'] and props['HostWall'] == run['wall']
                  and props['Role'] == run['role'], tag + ' identity')
            mesh = geom.create_shape(settings, item)
            vertices = shape.get_vertices(mesh.geometry)
            for i, (axis, length) in enumerate(zip('xyz', ['width', 'depth', 'height'])):
                check(equal(min(vertices[:,i]), p[axis]) and
                      equal(max(vertices[:,i]), p[axis]+p[length]), tag + ' ' + axis)
            measured = shape.get_volume(mesh.geometry)
            check(equal(measured, p.get('volume', p['width']*p['depth']*p['height'])), tag + ' volume')
            for k, expected in [('Thickness', thickness), ('GrossVolume', measured),
                                ('GrossArea', measured/thickness)]:
                check(equal(props[k], expected), tag + ' ' + k)
            area += measured/thickness
        check(equal(area, run['grossM2']), run['id'] + ' developed area')
        total += area
    check(not by_tag, 'unexpected membrane')
    drains = {p.Tag:p for p in model.by_type('IfcElement') if (p.Tag or '').startswith('Drainage/')}
    count = len(drains)
    for d in manifest.get('drainage', []):
        for i, part in enumerate(d['parts']):
            tag = f"Drainage/{d['roof']}/{i}"
            item = drains.pop(tag, None)
            cls, kind = {'outlet': ('IfcWasteTerminal','ROOFDRAIN'),
                         'gutter': ('IfcPipeSegment','GUTTER'),
                         'downpipe': ('IfcPipeSegment','RIGIDSEGMENT')}[part['kind']]
            check(item and item.is_a(cls) and item.PredefinedType == kind, tag + ' type')
            storey = element.get_container(item)
            props = element.get_psets(item)['Arqon_Identity']
            check(storey.Name == d['floor'] and props['Host'] == d['roof'] and
                  equal(props['Length'], part['length']), tag + ' host or length')
            mesh = geom.create_shape(settings, item)
            vertices = shape.get_vertices(mesh.geometry)
            expected = [(x,y,z+storey.Elevation) for x,y,z in part['mesh']['vertices']]
            check(len(vertices) == len(expected) and
                  all(min(dist(v,q) for q in vertices) < 1e-7 for v in expected), tag + ' geometry')
    check(not drains, 'unexpected drainage elements')
    expected = [p for p in model.by_type('IfcElement') if (p.Tag or '').startswith('Catchment/')]
    components = {p.Tag:p for p in expected}
    check(len(expected) == len(components), 'duplicate catchment tags')
    for idx, c in enumerate(manifest.get('catchments', []), 1):
        prefix = 'Catchment/' + c['spec']['id']
        for kind, entries in [('plane',c['planes']), ('outlet',c['terminals'])]:
            for part in entries:
                n = part['face'] if kind == 'plane' else part['n']
                tag = f'{prefix}/{kind}/{n}'
                item = components.pop(tag, None)
                check(item and item.is_a('IfcRoof' if kind=='plane' else 'IfcWasteTerminal'), tag)
                storey = element.get_container(item)
                check(storey.Name == c['spec']['floor'], tag + ' floor')
                props = element.get_psets(item)['Arqon_Identity']
                mesh = geom.create_shape(settings,item)
                vertices = shape.get_vertices(mesh.geometry)
                coords = [(x,y,z+storey.Elevation) for x,y,z in part['mesh']['vertices']]
                check((tag in removed or len(vertices)==len(coords)) and all(min(dist(v,q) for q in vertices)<1e-7
                      for v in coords), tag + ' mesh')
                if kind == 'plane':
                    volume = shape.get_volume(mesh.geometry)
                    check(equal(volume,part['planM2']*c['spec']['mm']/1000-removed.get(tag,0)),tag + ' volume')
                    check(equal(props['SurfaceArea'],part['surfaceM2']-sum(l['surfaceM2'] for l in lights if l['host']==tag)),tag + ' surface')
                else:
                    basin = next(b for b in c['basins'] if b['target']==f'outlet/{n}')
                    check(equal(props['ContributingArea'],basin['planM2']),tag + ' area')
        def check_basins(path):
            drawing = ezdxf.readfile(path)
            check(drawing.units==4 and not drawing.audit().errors, f'{path}: mm')
            areas = {}
            for e in drawing.modelspace():
                if not e.dxf.layer.startswith('BASIN_'):
                    continue
                check(e.dxftype()=='LWPOLYLINE' and e.closed and not e.has_arc and not e.has_width, str(path))
                pts = list(e.get_points('xy'))
                x0,y0 = pts[0]
                value = abs(sum((x-x0)*(v-y0)-(y-y0)*(u-x0)
                            for (x,y),(u,v) in zip(pts,pts[1:]+pts[:1])))/2e6
                areas[e.dxf.layer] = areas.get(e.dxf.layer,0)+value
            check(equal(sum(areas.values()),c['planM2']), f'{path}: catchment area')
            for basin in c['basins']:
                layer = 'BASIN_'+basin['target'].replace('/','_').upper()
                check(equal(areas.pop(layer,0),basin['planM2']), f'{path}: {layer}')
            check(not areas,f'{path}: extra layers')
        filename = f'C{idx:03}.dxf'
        check_basins(folder/filename)
        if office:
            check(not (office/filename).samefile(folder/filename),'Supply separate office files')
            check_basins(office/filename)
    check(not components,'extra catchment elements')
    water = [p for p in model.by_type('IfcElement') if (p.Tag or '').startswith('Stormwater/')]
    pieces = {p.Tag:p for p in water}
    check(len(water)==len(pieces), 'duplicate stormwater ID')
    for idx, network in enumerate(manifest.get('stormwater', []),1):
        prefix = 'Stormwater/'+network['spec']['roof']+'/'
        points = {p['id']:p['point'] for p in network['nodes']}
        boxes = {b['id']: b for b in network.get('boxes', [])}
        for key,b in boxes.items():
            obj = pieces[prefix+key]
            spec = b['spec']
            classification={'chamber':'INSPECTIONCHAMBER','trap':'SUMP','gully':'GULLYSUMP'}
            check(obj.PredefinedType==classification[b['kind']],key+' classification')
            props = element.get_psets(obj)['Arqon_Identity']
            sump = b['outlet']-spec['bottom']-spec['wall']
            check(equal(sump*(spec['size']-2*spec['wall'])**2/1e9,props['StorageM3']),key+' sump volume')
            check(equal(props['Rim'],spec['rim']/1000) and equal(props['OutletInvert'],b['outlet']/1000),key+' levels')
            for port in b['ports']:
                line = next(p for p in network['pipes'] if (p['from'],p['to'])==((key,port['other']) if port['out'] else (port['other'],key)))
                pt = line['start' if port['out'] else 'end']
                check(equal(pt[2]-line['mm']/2,port['invert']) and equal(dist(pt[:2],points[key][:2]),spec['size']/2),key+' connection')
        for p in network['pipes']+network['components']:
            tag = prefix + (p['from']+'/'+p['to'] if 'from' in p else p['id'])
            item = pieces.pop(tag, None)
            check(item is not None,tag)
            storey = element.get_container(item)
            check(storey.Name==network['floor'],tag+' storey')
            mesh = geom.create_shape(settings,item)
            vertices = shape.get_vertices(mesh.geometry)
            coords = [(x,y,z+storey.Elevation) for x,y,z in p['mesh']['vertices']]
            # Adjacent parts of one chamber can share vertices after IFC import.
            if p.get('id') in boxes:
                coords=list(set(coords))
                vertices=list(set(map(tuple,vertices)))
            check(len(vertices)==len(coords) and all(min(dist(v,q) for q in vertices)<1e-7
                      for v in coords), tag + ' vertices')
            props = element.get_psets(item)['Arqon_Identity']
            check(props['Role']==p['kind'],tag+' role')
            if 'from' in p:
                check(item.is_a('IfcPipeSegment') and equal(props['Length'],p['lengthM']) and
                      equal(props['Diameter'],p['mm']/1000) and equal(props['ContributingArea'],p['areaM2']), tag+' pipe')
        def check_network(path):
            drawing = ezdxf.readfile(path)
            check(drawing.units==4 and not drawing.audit().errors,f'{path}: mm')
            for key,box in boxes.items():
                spec=box['spec']
                for role,z in [('RIM',spec['rim']),('BASE',spec['bottom'])]:
                    edges=[e.dxf for e in drawing.modelspace() if e.dxf.layer=='BOX_'+role+'_'+key]
                    check(len(edges)==4 and all(equal(dist(e.start,e.end),spec['size']) and
                        equal(e.start.z,z) and equal(e.end.z,z) for e in edges),key+' '+role)
                bars=[e for e in drawing.modelspace() if e.dxf.layer=='GRATE_'+key]
                check(len(bars)==(9 if box['kind']=='gully' else 0),key+' grate')
            lines = [e for e in drawing.modelspace() if e.dxf.layer.startswith('SW_')]
            check(len(lines)==len(network['pipes']),f'{path}: line count')
            for j,p in enumerate(network['pipes']):
                layer = 'SW_'+('OVERFLOW' if p['emergency'] else 'PRIMARY')+'_'+str(j)
                hits = [e for e in lines if e.dxf.layer==layer]
                check(len(hits)==1 and hits[0].dxftype()=='LINE',layer)
                e = hits[0].dxf
                check(dist(e.start,p.get('start',points[p['from']]))<0.01 and dist(e.end,p.get('end',points[p['to']]))<0.01
                      and equal(dist(e.start,e.end)/1000,p['lengthM']),layer+' route')
        filename = f'W{idx:03}.dxf'
        check_network(folder/filename)
        if office:
            check(not (office/filename).samefile(folder/filename),'Supply separate office files')
            check_network(office/filename)
    check(not pieces,'unexpected stormwater elements')
    volume = 0
    for p in parts:
        name = p['id']
        item = model.by_guid(p['guid'])
        check(item in solids and item.Tag == name, name + ' identity')
        check(element.get_container(item).Name == p['floor'], name + ' storey')
        check(element.get_material(item).Name == p['material'], name + ' material')
        props = element.get_psets(item)['Arqon_Identity']
        check(props['Target'] == p['target'] and props['HostWall'] == p['wall']
              and props['ArqonId'] == name, name + ' host')
        for k, field in [('Thickness','thickness'), ('NetArea','area'), ('NetVolume','volume')]:
            check(equal(props[k], p[field]), name + ' ' + k)
        mesh = geom.create_shape(settings, item)
        vertices = shape.get_vertices(mesh.geometry)
        for i, (axis, length) in enumerate(zip('xyz', ['width', 'depth', 'height'])):
            check(equal(min(vertices[:,i]), p[axis]) and
                  equal(max(vertices[:,i]), p[axis]+p[length]), name + ' ' + axis)
        measured = shape.get_volume(mesh.geometry)
        check(equal(measured, p['volume']), name + ' mesh volume')
        volume += measured
    for i, d in enumerate(manifest['details'],1):
        filename = f'D{i:03}.dxf'
        compare_cad(folder/filename, d['parts'])
        if office:
            check(not (office/filename).samefile(folder/filename), 'Supply separate office files')
            compare_cad(office/filename, d['parts'])
    return dict(revision=manifest['revision'], sitePieces=sum(len(r['pieces']) for r in manifest.get('siteWalls', [])), siteDrawings=2 * len(manifest.get('siteWalls', [])), pieces=len(parts), volumeM3=round(volume,9),
                stormwaterElements=len(water), catchmentElements=len(expected), drainageParts=count, membraneSolids=len(membranes), membraneAreaM2=round(total,9),
                drawings=len(manifest['details']), sections=len(sections), officeComparison=bool(office))


if __name__ == '__main__':
    if len(sys.argv) not in (2,3):
        raise SystemExit('Use validate-exchange.py EXPORT_DIRECTORY [REFERENCE_DIRECTORY]')
    print(json.dumps(validate(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv)==3 else None)))
