# Construction configuration in Studio

Open Construction.arq and choose Construction beside Studies. Switch between Structure and Physical construction. Ground uses masonry and First uses LSF. Ground/Front has an ICF override. First/East uses a custom layer stack with EPDM for the waterproofing filter. This sample illustrates interaction only. Use Coordination.arq to see service routes.

## Edit the project

Choose building, floor or individual wall. The building option writes exterior defaults on all compatible room-based floors, replacing any previous floor defaults. Floor edits affect only the chosen level. Both preserve individually specified wall assemblies or thicknesses. For explicit construction select individual walls.

In individual mode use the selectors or click a wall in 3D. A generated cardinal room side receives a named wall declaration when edited. Check references that depend on the old generated ID. Give polygon sides a name in source first. A wall thickness expression replaced by an assembly can be restored with Undo.

The current model summary shows applied walls. The editor below it is a proposal. Choose one of six Areabranca study templates, an existing assembly or a saved local copy. Adjust materials, positive whole millimetres and order from outside to inside. Apply to project compiles the change before writing one editor transaction. Review any compiler diagnostic, especially at hosted openings or previously authored returns. Use Undo and Redo to compare and save the .arq for exchange.

Applied assemblies live in source. Local copies are stored in this browser and project material IDs must be available in the destination. Removing a local copy leaves the project unchanged. Switching the view never edits the file.

## Viewport

- Architecture restores normal visibility. Use Visibility for independent discipline and route filters.
- Structure shows members, slabs and the first wall construction phase. Physical construction shows the completed wall parts on supported cardinal exterior systems.
- Insulation includes returns and matches named insulation materials or common insulation IDs. Waterproofing isolates wall material IDs containing EPDM, membran, waterproof or imperme. An empty view indicates no visible matches.
- Services isolates installations while respecting discipline filters. Exploded layers separates assembly bands from their original positions. Use the spacing slider. The existing Explode control separates floors.
- Construction sequence shows cumulative wall phases from structure to finishes. This is a geometric study. It does not schedule trades or calculate structural or moisture performance.

Physical components use the six exact catalogue compositions. Edited stacks and unsupported walls use layered geometry. Custom phase and material roles rely on names. The viewer falls back to layers for walls exceeding its 3000-piece budget. Switching projects resets the display to Architecture. No membrane routes or engineered joints are inferred.
