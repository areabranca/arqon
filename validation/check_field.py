"""Reproduce the Feira fixture without loading Arqon code, models or reports."""
import argparse
from hashlib import sha256
import json
from math import hypot, sqrt
from pathlib import Path
import urllib.request

import ezdxf
import pyproj
from shapely.geometry import Polygon, box, shape
from shapely import transform

ROOT = Path(__file__).resolve().parents[1]
EX = ROOT / 'examples'
BASIS = 'a6770b30e1a3b9581a1248a7c268212a6027d6181ea359fb6c21673cf165e7a5'
GRID = pyproj.Transformer.from_crs(4326, 3763, always_xy=True)
ORIGIN = (-35117, 137650)
URL = 'https://ogcapi.dgterritorio.gov.pt/collections/{}/items?bbox=-8.55,40.9068,-8.5496,40.9078&limit=24&f=json'


def load(name):
    return json.loads((EX / name).read_bytes())


def project(feature):
    geom = transform(shape(feature["geometry"]), GRID.transform, interleaved=False)
    if geom.is_empty or not geom.is_valid:
        raise ValueError('Invalid geometry')
    return geom


def independent():
    cadastral = project(load('feira-dgt.geojson'))
    parcel, = cadastral.geoms
    dxf = ezdxf.readfile(EX / 'field.dxf')
    path, = dxf.modelspace().query('LWPOLYLINE[layer=="LIMITE"]')
    if not path.closed or dxf.units != 6 or any(v[0] for v in path.get_points("b")):
        raise ValueError('Expected a closed straight metre boundary')
    survey = Polygon(path.get_points('xy'))
    if not survey.is_valid:
        raise ValueError('Invalid DXF polygon')
    disputed = survey.symmetric_difference(parcel).area
    # GEOS discrete Hausdorff over polygon boundaries, with no densification.
    offset = survey.boundary.hausdorff_distance(parcel.boundary)
    values = dict(cadastreM2=parcel.area, surveyM2=survey.area,
                  areaDeltaM2=survey.area-parcel.area, sharedM2=parcel.intersection(survey).area,
                  cadastreOnlyM2=parcel.difference(survey).area,
                  surveyOnlyM2=survey.difference(parcel).area,
                  disputedM2=disputed, maxVertexOffsetM=offset,
                  areaWithin=disputed <= 2, positionWithin=offset <= .10)
    errors = []
    for f in load('survey-controls.geojson')['features']:
        pt, props = project(f), f['properties']
        east = pt.x - (ORIGIN[0]+props['x'])
        north = pt.y - (ORIGIN[1]+props['y'])
        error = hypot(east, north)
        errors.append(error)
        prefix = 'control/'+props['id']+'/'
        for key, value in dict(eastM=east, northM=north, errorM=error, within=error <= .10).items():
            values[prefix+key] = value
    values['controlRmsM'] = sqrt(sum(x*x for x in errors)/len(errors))
    layer, = load('feira-crus-2015.geojson')['features']
    edition = layer['properties']['data_pub_origem'][:10]
    if edition != '2015-06-05' or layer['properties']['fid'] != 113021:
        raise ValueError('Review changed CRUS edition or feature')
    values['crus/113021/edition'] = edition
    values['zoneCandidate'] = 'withheld'
    for key, geom in [('crus/113021/', project(layer)), ('restriction/1/', project(load('test-strip.geojson')))]:
        values[key+'cadastreM2'] = parcel.intersection(geom).area
        values[key+'surveyM2'] = survey.intersection(geom).area
    # Hand take-off from the two rectangular floors, including 0.1 m wall offsets.
    x, y = ORIGIN
    footprint = box(x+4, y+3, x+14, y+15)
    values.update(footprintM2=footprint.area, grossM2=2*footprint.area,
                  envelopeM2=parcel.buffer(-3, join_style='mitre').area,
                  minimumClearanceM=footprint.distance(parcel.boundary),
                  heightM=2*2.8+.2+.3, storeys=2, coveragePct=100*footprint.area/parcel.area,
                  far=2*footprint.area/parcel.area)
    return dict(format='arqon.validation/1', basis=BASIS, kind='gis',
                reference='DGT AAA001836887 · CRUS 113021 · simulated field.dxf',
                method='EPSG:3763 · pyproj / GEOS / ezdxf · hand take-off · historical layer excluded',
                day='2026-12-25', expected={k:round(v,8) if isinstance(v,float) else v for k,v in values.items()})


def snapshot(directory):
    result = {}
    for name in ['cadastro', 'municipios', 'crus']:
        url = URL.format(name)
        if directory:
            data = (directory / (name+'.json')).read_bytes()
        else:
            with urllib.request.urlopen(url, timeout=30) as response:
                data = response.read()
        collection = json.loads(data)
        if collection.get('numberMatched') != 1 or len(collection['features']) != 1:
            raise ValueError('Changed response. Inspect '+name)
        feature = collection['features'][0]
        props = feature['properties']
        geom = project(feature)
        parcel = project(load('feira-dgt.geojson'))
        if name == 'cadastro':
            checks = dict(id=props['nationalcadastralreference'], publishedM2=props['areavalue'],
                          identical=geom.equals(parcel))
        elif name == 'municipios':
            checks = dict(code=props['dtmn'], municipality=props['municipio'], containsParcel=geom.covers(parcel))
        else:
            archived = load('feira-crus-2015.geojson')['features'][0]
            checks = dict(id=props['fid'], edition=props['data_pub_origem'][:10],
                          identical=geom.equals(project(archived)), containsParcel=geom.covers(parcel))
        result[name] = dict(url=url, sha256=sha256(data).hexdigest(),
                            timestamp=collection.get('timeStamp'), **checks)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--live', action='store_true', help='Send public example bbox to DGT')
    group.add_argument('--responses', type=Path, help='Use saved DGT responses')
    args = parser.parse_args()
    output = snapshot(args.responses) if args.live or args.responses else independent()
    print(json.dumps(output, ensure_ascii=False, indent=2, allow_nan=False))
