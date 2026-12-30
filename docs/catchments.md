# Multi-plane roofs and catchments

Open Catchments.arq in Studio. Choose Construction → Catchments. The diagram numbers the vertices. White arrows in 3D show steepest descent on each plane. A gold line marks the ridge, dark lines follow valleys, and orange areas require review. The Architecture view shows the physical roof with Roof enabled.

Select vertex 6 and remove its outlet. The west basin turns orange. Restore it with Undo or Add outlet. Edit a vertex elevation in millimetres and apply to update every incident face. The source remains authoritative. Create the initial mesh and edit plan coordinates or topology in the source editor.

| Twin example | Plan area | Inclined area |
|---|---:|---:|
| West, vertex 6 | 18 m² | 18.32014 m² |
| East, vertex 7 | 30 m² | 30.26234 m² |
| Total | 48 m² | 48.58248 m² |

The example has two rectangular funnels. Each comprises four triangles with a common low vertex. Removing outlet 6 leaves 18 m² contributing to an internal low point. This is the area feeding the depression. The extent and depth of standing water are unknown.

## Authoring

Add one JSON comment per study to the main .arq file. The TypeScript wrapper parses this convention. Preserve the source with the project because the serialized edition 1 model and the Rust grammar omit these annotations.

```arq
// @catchment {"id":"Twin","floor":"Ground","mm":100,"points":[[0,0,3680],[3000,0,3680],[8000,0,3680],[8000,6000,3680],[3000,6000,3680],[0,6000,3680],[1500,3000,3320],[5500,3000,3320]],"faces":[[0,1,6],[1,4,6],[4,5,6],[5,0,6],[1,2,7],[2,3,7],[3,4,7],[4,1,7]],"outlets":[6,7]}
```

- Use a unique ID and an existing floor. Points are [x,y,z] in integer millimetres with z relative to the floor. Use a single height per plan coordinate. The top surface is extruded vertically down by mm, from 1 to 1000.
- Faces are zero-based point indices in counterclockwise order viewed from above. Share both indices of each common edge. Outlets name vertices receiving concentrated flow. Keep vertex and face order stable to preserve IFC identities.
- Each connected study allows up to 128 points and 192 triangles. Use up to 16 studies. C050 identifies invalid input, such as a crossing, T-junction, duplicate outlet, disconnected faces or invalid indices. Computational limits also fail explicitly.
- The mesh adds physical roof volume above any existing roof. In the example the flat roof represents a separate supporting deck. Coordinate its height and avoid duplicate layers. Outlets are nominal 120 mm markers without penetrations or automatic pipe connections.

## How to interpret the result

On each plane the solver compares times to downhill edges and clips the projected footprint into polygons. It carries these polygons through descending neighbouring triangles. Convergent edges collect flow, divergent edges separate it. At a sloped valley end the solver checks for an outlet and otherwise follows the steepest descending incident edge, using the lower vertex index for a tie.

Unassigned areas remain explicit. A closed vertex sink is labelled pond. Other outcomes include flat faces, level valleys, free edges and open endpoints. An unused outlet has zero contribution. A free edge does not automatically connect to an existing gutter. Check the target IDs in the legend, especially when colours repeat. The algorithm checks area conservation and reports projected and inclined areas separately.

This is geometric screening. There is no rainfall model, hydraulic sizing, spill simulation, obstruction model, or automatic connection to the independent [single-slope studies](drainage.md). The approximation at junctions follows edges. Review ambiguous cases against the design.

## Exchange

Use MCP read_project with thermal set to true and inspect thermal.catchments. Source dimensions in spec are in mm. Mesh and polygon coordinates are in metres. The bill measures vertical extrusion volume and counts outlets.

```sh
node tools/exchange.mjs examples/catchments.arq export50
node tools/section-gallery.mjs export50 export50/sections.html
python tools/validate-exchange.py export50
```

Use a new directory and install IfcOpenShell and ezdxf for the Python check. C001.dxf groups the first roof's projected regions by destination in millimetres. C001.csv lists areas and review status. The manifest includes the original topology, regions and seam lengths. IFC carries one IfcRoof per triangle and one IfcWasteTerminal per outlet with its projected contributing area. Section sheets require eligible assembly junctions.

The validator measures the DXF polygons and IFC volumes relative to the manifest. For an office comparison, supply a second directory with independently saved DXF files. Desktop review remains pending.
