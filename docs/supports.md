# Structural contacts

In Studio open Portico.arq → Studies → Exterior walls → Compare in 3D. Choose LSF, then Apoios na base, Lajes e coberturas no topo or Encontros de paredes. Pick a colour band to see element IDs. The comparator studies generated exterior variants. When the source already contains physical presets, Projeto original also preserves their assignments. Isolating a wall filters the display. JSON always covers the entire selected model.

For a before-and-after review, use **AI review → Structure · Compare revisions**. See [the structural coordination guide](estruturas.md) for what to request from the engineer.

## Reproduction

After npm run setup and npm run build:ts use fresh output names.

~~~sh
node tools/physical.mjs examples/portico.arq contacts.supports.json
node tools/physical.mjs examples/portico.arq supports.html
node tools/facade.mjs examples/portico.arq lsf lsf.arq
node tools/physical.mjs lsf.arq parts.json
node tools/render.mjs lsf.arq frame.png --options examples/views/structure.json
~~~

The .supports.json suffix analyses the original compiled project without changing wall assemblies. In MCP call read_project with {"supports":true} for this report and revision. In the Codex plugin also pass source. Omit supports for the usual full project response.

## Conventions and limits

- Author beams and columns with the existing .arq member syntax. A standalone comment such as `// @footing WestPad [-0.5,-1.5,-0.4,1,1,0.4]` adds a rectangular study solid. Supply a unique name and six world values in metres, lower x, y, z then positive width, depth and height. Up to 512 pads are accepted. A long rectangle can depict a strip. These annotations are consumed by the support tools and construction renders, outside the compiler model, IFC and quantities. Finish uses the architectural model.
- The report splits wall axes at solid boundaries, explicit slab edges and holes, flat roof limits and member extents. It uses a 0.000001 m coordinate tolerance, counts exterior polygon boundaries and excludes hole edges. Automatic slabs use room footprints. Forms and mitred walls are listed in skipped. Sloped roofs, soil and stair penetrations outside explicit slab holes are outside scope.
- Green means geometric contact at the sampled elevation. Orange means slab contact without another solid directly under that location. Red means no contact found. Grey means a lowest-level slab without foundation evidence. The review length sums orange and red wall intervals only. It excludes grey intervals and point checks. Missing evidence is never a capacity assessment.
- Column probes use base centres. Beam probes use nominal seats half a short side in from each end along the longest box dimension. A point or centreline may miss partial or eccentric bearings. Contacts are local, without recursive load tracing. Joints use the compiler's wall pairs, assembly IDs and vertical extents. A shared height does not establish a continuous material bond.
- In the LSF study Upper/Front spans 14 m. Ground/Transfer covers 12.30 m along that axis. Both 0.85 m returns require review. Removing EastPost should flag only the east beam seat. Keep the original file for comparison.
- Review guides by system: check block bonds and lintel ends for masonry, track and stud continuity for LSF, cast core continuity for ICF, bearing faces for concrete, post and rail positions for timber, and panel seats for CLT. Fasteners, reinforcement design, load transfer, stability and member sizing require separate professional review.

Use connections.bearings from read_project with supports set to true to review direct and projected area in m² and signed centroid offsets in mm. Distinguish an empty area from a centred contact. Check actual slab boundaries and material zones. See docs/bearings.md for limitations.
