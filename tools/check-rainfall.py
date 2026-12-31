"""Independent numerical regression for the Twin demonstration only."""
import csv
import json
import math
import sys
from pathlib import Path


def close(actual, expected):
    if not math.isclose(float(actual), expected, abs_tol=1e-7, rel_tol=1e-7):
        raise ValueError(f'{actual} differs from {expected}')


def validate(folder):
    report = json.loads((folder/'manifest.json').read_text())['rainfall'][0]
    spec = report['spec']
    # Use the dimensions of the two rectangular roof footprints and the printed A/10 curve.
    assert spec['region'] == 'A' and spec['years'] == 10 and spec['minutes'] == 5
    rain = 290.68 / 5**0.549
    close(report['mmH'],rain)
    close(report['totalLs'],rain*(3*6+5*6)/3600)
    # The centre chamber is at -320 mm and the outfall at -480 mm, 2300 mm apart.
    rows = {r['from']: r for r in csv.DictReader((folder/'H001.csv').read_text().splitlines())}
    assert len(rows)==8
    for inlet,area in [('R6',18),('R7',30)]:
        row=rows[inlet]
        close(row['demand_l_s'],area*rain/3600)
        close(row['capacity_l_s'],0.00025*100**2.667*0.25**1.5)
    main=rows['J']
    close(main['demand_l_s'],48*rain/3600)
    if 'J' not in spec['bore']:
        assert main['status']=='missing' and not main['capacity_l_s']
    else:
        radius=spec['bore']['J']/2000
        area=math.pi*radius**2
        wetted=math.tau*radius
        velocity=(area/wetted)**(2/3)*math.sqrt(160/2300)/0.013
        capacity=1000*area*velocity
        close(main['capacity_l_s'],capacity)
        assert main['status']==('over' if 48*rain/3600>capacity else 'within')
    print(folder.name, main['status'], main['demand_l_s'], main['capacity_l_s'])


if __name__=='__main__':
    validate(Path(sys.argv[1]))
