# Skylights and roof openings

Open [Skylights.arq](../examples/skylights.arq) and enable Roof. In Studio use Construction → Catchments & skylights. Edit the position, opening, curb, insulation and apron in millimetres. Apply to compile the revision. The sheet links use the applied geometry. Review both XZ and YZ details and export A3 SVG at 1:5 or 1:10, or DXF in real millimetres.

## Hosting

Use one single-line annotation per opening. This example refers to the Twin catchment in the linked study.

```text
// @skylight {"id":"Studio","roof":"Twin","x":4800,"y":500,"width":1200,"length":800,"curb":220,"insulation":60,"flashing":100}
```

For a standalone flat roof use the floor and room name, e.g. `"roof":"Ground/Hall"`, without a catchment. With a catchment, reference its ID and the footprint locates the plane. An underlying flat room roof on the same floor is cut automatically. A shaft connects the top of the flat slab to the inclined underside. Set `"open":true` for an unglazed opening with a curb.

X and Y locate the minimum plan corner in project coordinates. Width follows X and length follows Y. All dimensions are integer mm. Curb is vertical height, insulation wraps its outside and flashing extends past the waterproof upstand. Study defaults are a 50 mm curb wall, 2 mm sheet, 60 mm frame height and inset, and 24 mm glazing. These are geometry assumptions for design review.

Keep the entire flashing strictly inside a single triangular face and, where applicable, one room. Even a coplanar triangulation seam is a boundary in this release. The compiler rejects duplicate IDs, overlapping aprons, drain conflicts and unsupported hosts with K058. Independent membrane runs on roofs, ceiling systems, multiple catchment systems per floor and separate roof forms such as hip and cross require separate modelling.

## Quantities and review

The study cuts 0.96 m² in plan. Vertical thicknesses of 100 and 220 mm remove 0.096 and 0.2112 m³ respectively. The roof bill uses net volumes. The rainfall model retains gross projected area, including glass. Check water diversion at the curb and ponding on flat surfaces. Targets identify the original face drainage destinations. No local rerouting, hydraulic recalculation around obstacles, structural trimming or manufacturer approval is implied.

With the SDK built and exchange validator dependencies installed, run in a fresh directory.

```sh
node tools/exchange.mjs examples/skylights.arq /tmp/roof-study
node tools/section-gallery.mjs /tmp/roof-study /tmp/roof-study/sections.html
python tools/validate-exchange.py /tmp/roof-study
```

Compare K001.csv, the two local sections per light and model.ifc. IFC uses a separate opening relation per host, one IfcWindow of type SKYLIGHT on the upper opening when glazed, and named proxy solids for the construction details. The validator measures host volumes before and after subtraction. MCP read_project with thermal enabled includes thermal.skylights. Review all dimensions, supports, glass specification and waterproofing against project and supplier sections before construction.
