# Site walls and fences · RC.18.60

Open SiteWalls.arq in Studio and select Construction → Site walls and fences. Select a run, inspect its elevation and section, move the gate preview, edit dimensions and apply. The slider changes the view only. The closed position is used for quantity and IFC output.

[The synthetic study](../examples/site-walls.arq) has four independent 12.70 m runs, three gates totalling 5.20 m and 30 posts. Net enclosure length including posts is 45.60 m. The runs deliberately stop before corners. No mitre, shared corner, surveyed ground or automatic terrain model is implied.

## Source

Add one JSON comment per run to an edition 1 project with the named floor. Use integer millimetres throughout the annotation. The separate parcel polygon uses metres.

```text
// @siteWall {"id":"Front","floor":"Ground","kind":"masonry","line":[[0,0],[10000,0]],"levels":[0,0,180],"height":1600,"width":200,"post":240,"spacing":2200,"footing":[550,350],"cap":50,"gates":[{"type":"pedestrian","at":1250,"width":1100}]}
```

- Replace `line` with `"edge":0,"inset":350` for the first directed parcel edge offset towards the interior. Optional `trim` removes the same length at each end. Heights in `levels` are relative to the storey, equally spaced along the resulting axis. Interpolation is linear.
- Use masonry, concrete or stone for solid walls. Optional `retained` indicates the difference between grades on the section of a solid ungated wall. It does not size the structure. Wood and metal use vertical slats and rails. Mesh uses a bounding panel. Panel volumes are geometric proxies, unsuitable for ordering wire.
- Specify post side, maximum pitch, footing [width,depth] and cap thickness (zero to omit). Bays and posts step independently. Footings are omitted across clear openings. No gate track, structural reinforcement or foundation design is inferred.
- List pedestrian, swing and sliding gates by increasing clear start station `at` after trimming. Reserve both posts. W060 rejects malformed declarations, invalid combinations, overlapping posts and duplicate IDs.
- The example flags the East panel gap and West gate grade. The 100 mm bay and 30 mm gate relief thresholds are review heuristics. Change Front footing depth from 350 to 920 to screen against Silt/Main, sliding width from 2800 to 3300 for insufficient runback or inset from 350 to 100 for parcel encroachment. Conservative envelopes may overreport. Check actual survey, grade, gate travel, pipe and chamber clearances independently.

## Reproduce

```sh
npm run build:ts
node tools/exchange.mjs examples/site-walls.arq /tmp/site-study
python tools/validate-exchange.py /tmp/site-study
```

Use a new directory and install IfcOpenShell and ezdxf in the validation environment. Compare Fences.csv with IFC elements tagged SiteWall/run/role/index. Boundary files show each local elevation and one transverse section at a representative bay in SVG and millimetre DXF. SITE_GRADE is a graphic guide. In MCP request read_project with thermal enabled and inspect thermal.siteWalls. Keep the compiled source with the model to retain annotation data.
