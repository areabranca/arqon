# Stormwater networks and overflows

Open Stormwater.arq in Studio and choose Construction → Stormwater network. Select R6 and simulate a blockage. Select Spill and block the overflow as well. Undo restores the previous scenario. Source edits persist in the project draft. Clear both blockages before using the baseline.

| Scenario | Primary | Emergency | Unserved |
|---|---:|---:|---:|
| Original | 48 m² | 0 m² | 0 m² |
| R6 blocked | 30 m² | 18 m² | 0 m² |
| R6 and Spill blocked | 30 m² | 0 m² | 18 m² |

The example uses a synthetic uniform 60 mm/h input. After the first blockage the potential rain on the two assigned areas is 0.500 and 0.300 L/s. Changing the rain changes the volume rate only. Clear the field to omit this calculation. No Portuguese design rainfall or other regional default is assumed.

## Declare a network

Use one JSON comment per [catchment](catchments.md) in the main source. The TypeScript wrapper reads this convention. Preserve the source when exchanging models. The Rust grammar and serialized edition 1 model omit these annotations.

```arq
// @stormwater {"roof":"Twin","rain":60,"nodes":[["West","bend",1500,3000,-180],["East","bend",5500,3000,-180],["J","chamber",3500,-700,-320],["Main","outfall",3500,-3000,-480],["Spill","overflow",1100,3000,3470,6],["Edge","bend",-700,3000,3390],["Foot","bend",-700,3000,-120],["Safe","outfall",-700,-2700,-260]],"links":[["R6","West",110],["West","J",125],["R7","East",110],["East","J",125],["J","Main",160],["Spill","Edge",90],["Edge","Foot",90],["Foot","Safe",110]],"blocked":[]}
```

- Roof refers to a catchment ID. Each outlet vertex supplies an automatic R-prefixed inlet with its position and contributing plan area. Keep vertex indices stable.
- Nodes are [id, kind, x, y, z] in whole millimetres. Z is relative to the catchment floor and may be negative. Use bend, chamber, outfall or overflow. An overflow needs a sixth field giving its protected outlet index. Its crest must lie within that basin in plan, above the inlet and at or above the local surface.
- Links are [from, to, nominal diameter in mm]. Each node can feed one downstream link. Several branches may enter a chamber. Use distinct nodes for turns. A vertical segment is a downpipe. Other segments are collectors with signed fall percentages. All links require a positive drop to pass the screen.
- Blocked is an optional list of unavailable node IDs. The network supports up to 256 explicit nodes and 384 links per roof. Invalid references and malformed fields produce S051. Missing downstream links, cycles, isolated nodes, horizontal runs and backfalls remain visible for review.
- Use the Studio panel to change diameters, node elevations, rainfall and blockages. Edit the source to change topology. Inlet positions follow roof vertices. Blue shows active main pipes, amber marks emergency branches including standby pipes, grey marks inactive main sections and red flags faults. Green marks discharge points.

## Routing assumptions

Each basin contributes once. A valid primary path takes priority. If unavailable, the full area is assigned to its valid emergency route. The two paths must have no common node except their final outfall. Otherwise the area remains unserved. Areas without a catchment outlet remain unserved too. Merging collectors sum their upstream contributions.

The emergency scenario assumes water reaches the declared crest. It does not simulate ponding, overtopping, blockage timing, losses, surcharge or downstream capacity. Uniform potential rainfall is projected area times mm/h divided by 3600, in L/s, without runoff reduction. It is not a pipe sizing or compliance result. Coordinate real penetrations, chambers and discharge locations separately. Pipe envelopes are solid nominal cylinders. Fittings and chambers are schematic markers.

## Exchange and checks

Use MCP read_project with thermal set to true and inspect thermal.stormwater. Routes include both paths and their availability. Each outfall reports its assigned area and optional potential rainfall. The bill measures pipe axes in metres and counts chambers, overflows and outfalls. The public BillItem union adds collector, chamber, overflow and outfall. Update exhaustive switches in consumers.

```sh
node tools/exchange.mjs examples/stormwater.arq export51
node tools/section-gallery.mjs export51 export51/sections.html
python tools/validate-exchange.py export51
```

Use a new directory. W001.dxf contains directed three-dimensional axes in floor-local mm. W001.csv includes drop, slope, length, diameter, contributing area and branch. The manifest contains the scenarios and issues. IFC includes pipe segments, inspection chambers, overflow markers and proxy outfalls. The Python check uses IfcOpenShell and ezdxf to reconcile IFC geometry and selected properties, CAD endpoints, lengths, catchment areas and section profiles against the manifest. Desktop CAD validation and independent professional review are pending.
