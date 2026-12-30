# Bearing areas and construction details

In Studio open Portico.arq → Studies → Exterior walls → Bearing areas. Choose LSF and Upper/Front · Base. Move the section to either end, then back to the middle. Drag the local 3D view to orbit. Use Separar to pull the layers apart. Projeto original shows the source assemblies. Other choices replace eligible floor defaults on a copy. The study is read-only.

## Reproduce the study

From a checkout with npm run setup and npm run build:ts, use new output names. The suffix .bearings.html selects the section viewer. The HTML embeds compiled project data. Treat the file as confidential if the project is private.

~~~sh
node tools/physical.mjs examples/portico.arq portico.bearings.html
node tools/physical.mjs examples/portico.arq original.supports.json
node tools/facade.mjs examples/portico.arq lsf lsf.arq
node tools/physical.mjs lsf.arq lsf.supports.json
~~~

MCP read_project with {"supports":true} returns connections.bearings for the supplied project. In plugin mode also pass source. CLI JSON includes the source revision. The viewer exports the selected model's contact report, including bearings at its root. The full report includes skipped geometry.

## Reading an interface

- Coordinates use world metres. Nominal area is the plan area of the wall solids meeting a base or top, the column base, or a beam end region. Door thresholds and any other full-depth missing portions are excluded. Beam end regions extend inward by one short side, capped at half the long dimension. These are inspection regions, not specified bearing lengths.
- Direct area intersects the face with the union of elements touching it, including nominal slab or flat roof boundaries. The coordinate tolerance for elevations is one micrometre. Zero-width contact gives no area. Overlapping polygons count once. Internal rings subtract holes.
- Projected area includes directly touching non-plate elements and elements aligned through one slab. The slab footprint clips the latter. This excludes the slab itself and flat roof coverings. It cannot trace transfer through multiple levels. A missing projection may simply reflect unmodelled foundations.
- Each measure reports area in square metres, coverage as a fraction of nominal area, status, centroid in metres and offsetMm as the signed X and Y displacement from the nominal centroid. Empty contact has null centroid and offset. A centroid can fall in a void. These offsets describe geometry only.
- An automatic slab follows the room outline. In the LSF example the 14 m front wall is 297 mm thick. Its nominal area is 4.158 m². The slab covers 148.5 mm of width along its length, giving 2.079 m². The beam aligns with 12.30 m of that strip, giving 1.82655 m². The direct centroid moves 74.25 mm towards positive Y. Check the authored slab edge before treating the overlap as an intended detail.
- On single-sided cardinal walls, layers show gross material zones. Same-material coverage measures plan overlap with the same material identifier on another wall across the interface. A slab can still separate those zones. Cavities and stud bands do not represent solid material. The check cannot establish thermal continuity, load capacity, stability or code compliance.
- The exploded view crops a 1.12 m square around the cut. The SVG shows a transverse section of contacting volumes, clipped to a fixed drawing window. The full plan is fitted to the screen. Choose 1:5 or 1:10, export SVG, print at actual size without fit-to-page and verify the 100 mm model bar measures 20 or 10 mm on paper. Use 1:10 to include a deeper slab and its supporting beam. Separation never changes the SVG dimensions.
- This is a geometric study for coordination. Fasteners, rebar design, construction tolerances, material strength and fabrication drawings require independent review. See [supported elements and conventions](supports.md).
