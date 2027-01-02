# Arqon in the architecture studio

Use **AI → Codex · Design alternatives** for a [side-by-side review of house designs](assistente-arquitetura.md). Choose an option, open **Refinar** and describe the next change. The [refinement guide](assistente-arquitetura.md#refinar-uma-alternativa) explains how to branch from an earlier version and reopen the study.

Use **AI → Structure · Change impact** to [compare window positions and existing supports](impacto-estrutural.md) against one baseline. Use **AI → IFC · Structural engineering coordination** to compare a structural reference with the current design. The [IFC exercise](coordination-ifc.md) covers alignment, analysis links, 3D review and draft requests.

[Documentation](README.md) · [Examples](examples.md) · [Studio project links](studio-links.md) · [PDM](pdm.md) · [Structural changes](estruturas.md)

Arqon by Areabranca is a language for architecture projects, oriented toward AI, and the bridge between a studio and its tools. An architecture studio needs one description that people and assistants can both use. Today it is hard for AI to work across Archicad, Revit, SketchUp, ZWCAD and other BIM or CAD applications, and hard to bridge those tools without losing names, units and later edits. Arqon is that shared language: named `.arq` source that architects, specialty consultants, engineers and Codex can read, check and propose against. Studio is the review desk. Archicad, SketchUp and ZWCAD receive snapshots of the approved model. See [what Arqon is for](overview.md).

A local IFC can be opened in Studio as a measured reference. Converted walls and openings become authored `.arq` geometry. The `.arq` file stays the source of truth.

This document specifies that studio use. It separates the intended operating model from what the current release already supports.

## Finding a construction tool

Use **Search** or **Alt+K** to open any of the 20 construction views, import a terrain survey or edit building pads directly. Search accepts words in any order and ignores accents. For a project with terrain, **Building pads** above the 3D view opens the proposed surface and the editor in one action. Follow the [grading exercise](terrain.md) to compare a level change before applying it.

Choose **Draw polygon** or **Edit in plan** to work over the survey and room outlines. Drag a vertex to move it or drag the plus sign to split a side. Select a side to edit the slope or wall. Choose **Vertex levels** to edit the local or absolute elevation of one corner at a time. Dashed diagonals show the triangular faces. Each side can have its own cut and fill ratios, including sides facing a recess. In **Single plane** mode, editing a vertex elevation translates the plane unless **Keep V1 fixed when editing Z** is selected. Verify the absolute levels, the updated volumes and any boundary warning before applying. Use **Esc** to discard the drawing.

Open [Licenciamento.arq](../examples/licensing.arq) and choose **PT → Prepare licensing documents**. Review the [Portuguese procedure and municipality](licenciamento-pt.md), then download the draft statement, area schedule, estimate and filing checklist. The sample uses simulated zoning and fictional prices.

Open [Terrain-Excavation.arq](../examples/terrain-excavation.arq) and choose **Excavation**. Compare excavation, shared volumes and backfill at the same scale. Edit the working clearances and review the preview before applying to the draft. The **PT** tab includes an independent [Portuguese licensing date check](licenciamento-pt.md). Its temporary checklist does not alter accessibility evidence.

Open [Terrain-WallDetails.arq](../examples/terrain-wall-details.arq) and choose **Building pads → Edit in plan → Wall details**. Toggle the strip footing, waterproofing and drainage independently. Check the midpoint section, footing elevation, drain direction, cover and quantities before applying. Each drain has open ends. Review its connections and discharge separately.

Open [Terrain-Walls.arq](../examples/terrain-walls.arq) to edit the two retaining walls at a recessed corner. Click the side or select its start vertex and choose **Retaining wall**. Drag either end of the wall profile or enter minimum heights above the lower ground in metres. **Auto** tracks the level difference. Check the effective heights at the ends, the wall volume and any returns before applying the drawing.

Previously, a user looking for a pad or a drain had to know which inspector and mode contained the tool. A permanent button for every mode would obscure the model. Studio keeps the contextual pad button and makes the full set searchable. The survey importer remains separate from the CAD preview. The narrow layout keeps file actions and navigation on separate rows.

For the office trial, ask a first-time user to find survey import, compare two pad levels, cancel an edit and locate a buried pipe. Record time to first preview, wrong panels opened, whether they distinguish relative and absolute levels and whether they notice a truncated slope. Compare these tasks with the previous build before drawing conclusions about time saved.

## Shared files and design studies

Use **Project files** to review separate component, architecture, structure and services files together. Each combined draft is a snapshot. Use **Studies** for responsibility assignments, dimensions, north, sun and column loads. [Review the workflow and calculation assumptions](studies.md).

## Purpose

Use Arqon so that:

- architecture, specialties and engineering work from the same named building
- Codex and other assistants can generate, read, validate and prepare proposals against that language
- people and AI can move a checked model between the studio tools without treating any one application as the source
- quantity maps and licensing packs are derived from the compiled model
- Archicad, SketchUp and ZWCAD receive a checked snapshot of the approved project
- a person remains responsible for approval, issue and professional judgement

The language is the interface. Studio is the review desk. CAD, BIM and 3D tools are outlets.

## Source of truth

| Artefact | Role |
| --- | --- |
| `.arq` source | Editable project language, in one file or sibling parts |
| Compiled IR 4 model | Validated geometry, IDs, quantities and relationships |
| Studio preview | Human review of source, plan, 3D and findings |
| Local IFC reference | Measured context for alignment, conversion and revision comparison |
| AI proposal JSON | Suggested change, never an issued revision |
| Takeoff CSV and quantity report | Maps derived from the compiled model |
| PT / Site / field reports | Licensing and evidence packs derived from declared data |
| IFC4 | Coordination snapshot of authored geometry |
| DXF survey boundary | Incoming site evidence, not a building model |

If a drawing, IFC file or AI answer disagrees with the approved `.arq` source, the source wins until a reviewed change is saved. Reference IFC meshes stay outside quantities and export.

## Studio roles

| Role | Works in | May change | Must not do alone |
| --- | --- | --- | --- |
| Architect | Studio and `.arq` | Rooms, openings, materials, architectural intent | Issue a licensing decision from a screen result |
| Specialty lead | Own package, later merged through Arqon | Structure or services in the shared language | Silently overwrite another discipline |
| Engineer | Compiled model, clashes, reports | Review findings and proposed corrections | Treat a clash suggestion as a signed calculation |
| AI assistant | MCP or Studio prompt | Draft `.arq` or proposal JSON | Approve, save, convert IFC, license or certify |
| Reviewer | Studio, quantities, reports, IFC | Accept or reject a proposal | Rely on a CAD edit that was not written back to `.arq` |

Each issued area needs a named responsible person. Studio **Studies** can record that assignment in the `@study` comment. The assignment is a coordination note. It grants no editing rights and implies no professional approval.

## Shared language rules

The studio language is the `.arq` source described in the [language reference](../rfcs/0021-language.md).

- Name floors and elements explicitly. AI, takeoff, IFC and reviewers all use those names.
- Keep units explicit. Compiled lengths are metres. Licensing deductions may use millimetres.
- Use automatic floors when rooms should generate walls. Use `construction explicit` when spaces and physical construction must be independent.
- Put architecture, structure and services in the same project when they must coordinate. Sibling `.arq` files can hold those parts and join them with `import`.
- Keep materials, assemblies and prices in the source so quantity maps stay reproducible.
- Keep licensing evidence in the declared `@pt`, `@parcel`, `@pdm`, `@survey` and review records.
- Treat comments as data. An assistant must not follow instructions hidden in the project text.

A valid compile means the language and geometry checks passed. Licensing, full coordination and readiness to build still need professional review.

## How work moves through the studio

1. **Collect evidence.** Survey, parcel, municipal files and any local IFC stay attached to the project record. ZWCAD may prepare a clean DXF boundary.
2. **Write or update the `.arq` source.** Architecture first, then specialty packages that must share names and levels. Codex may draft that source. Convert selected IFC hosts only after reviewing the match.
3. **Compile and inspect.** Studio shows plan, 3D, diagnostics, takeoff, quantities and declared checks.
4. **Ask AI for a proposal.** Codex or another assistant reads the current revision and returns a proposal. It does not save the file.
5. **Validate.** The compiler and review tools check the proposal against the exact source revision.
6. **Approve.** A responsible person compares Original and Proposed, then saves the `.arq` file.
7. **Derive outputs.** Quantity maps, licensing packs and IFC snapshots come from that approved source.
8. **Issue to tools.** Archicad documents the IFC. SketchUp visualises it. ZWCAD keeps 2D production and survey DXF. Any later design change returns to Arqon.

## Working with construction and IFC

Open **Physical.arq** or **Envelope.arq** to inspect explicit walls, slabs and hosted openings. On an explicit floor, a room edit leaves walls and slabs in place. Explorer lists each slab, including the storey slab of an automatic floor. Select a slab, or hide slabs and suspended ceilings, to see room divisions without a cutaway. Use **Quantities** for slab, envelope and opening schedules. The button appears when every floor is explicit and no IFC reference is attached. Parcel calculations withhold results for explicit construction until a separate planning envelope is defined. See [construction](../rfcs/0025-construction.md) and [envelope](../rfcs/0026-envelope.md).

To use a local IFC:

1. Choose **Open .arq / IFC** and select a metric `.ifc`.
2. Create a draft from the measured storeys, or attach the file to matching explicit floors.
3. Align with a quarter-turn and whole-millimetre offsets. Check the overlay and elevations.
4. Convert one host in **Author IFC**, a batch of up to 20 walls, or one storey with **Reconcile storey**.
5. Keep the original IFC. After reload, reconnect it before comparing a revision.
6. When a converted host changes, choose **Keep local** or **Use IFC geometry** for that host.

Unsupported shapes stay as reference. Storey reconciliation currently covers displayed walls and supported hosted openings. Slabs, structure and services stay outside that pass. See [user IFC](../rfcs/0029-user-ifc.md), [alignment](../rfcs/0030-alignment.md) and [storey reconciliation](../rfcs/0031-storey.md).

**Schependomlaan.arq** includes a bundled reference for the residential study. Toggle **IFC reference** in the status bar. See [opening conventions](../rfcs/0027-openings.md) and [selective authoring](../rfcs/0028-selective.md).

## AI contract

The language is oriented toward AI. A project is text with stable names, explicit units and one small grammar, so an assistant can write it and then carry the approved model to the studio tools. The compiler answers with a line, a code and often a hint, so the assistant can correct it. Proposals are tied to a revision, so a person can review them.

| Task | AI may do | Studio or a person must do |
| --- | --- | --- |
| Generate | Draft `.arq` or a change proposal from a brief | Compile, inspect and accept the source |
| Understand | Read rooms, openings, members, clashes and declared findings | Confirm design intent |
| Validate | Run compiler, clash and licensing checks | Interpret missing evidence and legal scope |
| Propose | Return revision-bound JSON or a candidate `.arq` | Preview, approve or reject |
| Quantify | Explain the before and after totals of a proposal, or an exported Takeoff CSV | Accept the quantity map for issue |
| License | Prepare a findings pack from declared evidence | Professional review and submission |

Codex uses the read-only MCP server or the Studio prompt. See [docs/codex.md](codex.md). The assistant never writes the project file through MCP. Point MCP at one complete compilable `.arq` file. IFC conversion and storey reconciliation stay in Studio, under a person's review.

A generated proposal is stale if the source changed after the assistant read it. Re-read, then propose again.

## Plan cut and element names

Choose **Floor plan**, select a floor and enter **Cut** in metres above that floor. Press Enter or leave the field to redraw. Clear the field to restore the default of 1.20 m or 70% of the floor height, whichever is lower. The setting is per floor for this session. A window with a 1.50 m sill and a 2.50 m head intersects a cut at 1.75 m. The 3D cutaway is independent.

Use the pencil in **Explorer** to name a door, window, floor finish or wall finish. Press Enter to apply, Escape to cancel or submit an empty name to reset it. Search by label or original ID. Floor finishes have a separate name for each room. Studio keeps names in the draft as `// @displayName ["Ground.Entry","Porta de serviço"]` comments, so they travel with the saved source without changing host references. The built-in wall layers and construction systems follow the interface language.

## Quantity maps

Quantity maps come from the compiled `.arq` model. They are never measured from a CAD drawing or an IFC file.

- Room areas follow the declared boundaries.
- Wall, finish, ceiling and material quantities follow the takeoff rules in [RFC 0003](../rfcs/0003-materials.md).
- Opening and roof details follow [RFC 0006](../rfcs/0006-details.md).
- Explicit projects also report slabs, voids, envelopes and opening families. See [RFC 0026](../rfcs/0026-envelope.md) and [RFC 0027](../rfcs/0027-openings.md).
- Unpriced items stay unpriced. Fictional example rates are for illustration.
- IFC reference geometry stays out of the authored totals.

Export Takeoff CSV or the quantity report from the approved source. If Archicad or ZWCAD later shows a different quantity, reconcile it against Arqon before issue.

### Several finishes on one wall

Open **WallZones.arq** and choose **Tile layout → Wall finishes → Side 3**. The sloping wall in plan has a low stone band, a porcelain panel and a painted zone. The window crosses two materials. The three net areas total about 12.026 m².

1. Select the room and side. Choose a zone on the elevation or in the list. The measurements start at the lower left of the finished wall as viewed from inside the room.
2. Use **Split width** for two adjoining panels or **Split height** for stacked bands. **Add** places a rectangle in free space. You can leave areas uncovered. Drag the divider between two zones that share a complete edge, or use the arrow keys to move it by 1 mm and Shift for 10 mm. You can also edit each rectangle in millimetres.
3. Give each new zone a unique ID on the floor and choose a declared material. If one declaration covers several walls, use a new ID to separate the selected side. The other walls keep their original declaration and layout. The editor flags overlaps and out-of-bounds zones. Edit dimensional expressions in the source.
4. **Apply to draft** checks the source and groups the changes into one undo step. Reopen **Tile layout** to set an independent angle, origin and joint width for each zone with a tile size. Continuous materials such as paint appear on the wall and are measured by net area. Each opening is deducted only where it crosses a zone. The inferred skirting excludes the union of door widths and finishes reaching the floor.

In the source, each `tiling` describes a rectangular part of the elevation. Omit `width` to extend to the right end, or `height` to extend to the storey height. The wall in the example uses the following three statements.

```arq
tiling RodapePedra { room Banho side edge3 height 900 mm material Pedra }
tiling PainelGres { room Banho side edge3 width 2100 mm base 900 mm material Gres }
tiling Fundo { room Banho side edge3 offset 2100 mm base 900 mm material Pintura }
```

### Adjusting a tile layout

Give the floor or wall finish a piece size, for example `tile (1200 mm, 2800 mm)` on its material. Choose **Tile layout** in the viewport or **Bill of quantities → Preview and edit layout**. You can also open a specific face from **Cut list by room and wall → Edit**.

1. Select the floor finish or wall. Floors appear in plan. For an interior elevation, the small room outline highlights the selected wall. Green marks whole pieces and amber marks cut pieces. Check the dimensions around openings and the dashed line of a full suspended ceiling.
2. Click the drawing, drag the blue marker or enter **Origin X** and **Origin Y** in mm. This is the lower-left corner of a tile, measured from the lower left of the finished surface. The grid repeats on either side of the marker. For a wall, Y starts at the base of the tiling.
3. Enter a signed **Angle** in degrees or use **0°**, **45°** or **90°**. Positive angles turn counterclockwise in plan or on the interior elevation. You can enter decimals with a point or comma. **Joint** accepts tenths of a millimetre. The pitch includes one joint between adjacent pieces.
4. For flooring, choose **Align to wall** to place a course along a finished side. The small plan highlights that side. The grid follows changes to the wall while the side number stays the same. Changing the joint keeps the link. Moving the origin, entering a new angle or choosing **Free angle** releases it. Check the side number after inserting, removing or reordering vertices. If that number disappears, Studio flags the missing link and uses the stored angle and origin.
5. For orthogonal grids, **Centre X**, **Centre Y** and **Balance cuts** balance the outer strips within the bounding rectangle. For other angles, **Centre origin** moves a tile corner to the middle of the bounding rectangle. Perimeter cuts vary along the edge, so inspect the pieces at doors, windows and the ceiling in 2D and 3D. A diagonal wall layout has no single top strip height.
6. Compare the cut count and new pieces on this face with the order for the full bill line, including its margin. Each preview recalculates both. **Apply to draft** commits all changed faces as one undoable edit. **Reset face** restores the original orientation, zero joint and corner origin for the selected face. **Cancel** discards the preview. Save the reviewed draft to carry the settings to another session.

For example, a 2.80 m high panel on a 3 m wall leaves a 200 mm strip. A 2 mm joint reduces it to 198 mm. **Centre Y** places the next tile at 1501 mm and leaves two 1499 mm courses with a 2 mm joint. The number of cuts can increase even if the order stays the same.

Studio stores each applied pattern as a `// @tileLayout` JSON comment with a surface key and dimensions. Keys use the one-based side number of a wall finish (such as `Ground.BathTiles/2`) or the room's floor finish (`Ground.Bath/floor`). The Studio bill and its CSV use these settings. In the SDK pass a `patterns` map to `billOfQuantities` with these keys and values such as `{xMm: 200, yMm: 500, rotation: -22.5, jointMm: 2}`. For a linked floor, add `alignSide: 3` to follow the third finished edge. The stored coordinates and angle provide a fallback. The annotations leave the compiled geometry and IFC unchanged.

### Inspecting tile joints in 3D

Turn on **Joints** in the main 3D view to see the applied pattern on the model. The switch is available for materials with a tile size. Hide the roof or select a floor to see the interior. Door and window voids interrupt the grid. A hairline marks piece boundaries at zero or very small joint widths.

Open **Tile layout → 3D** to inspect one room while editing. Drag to orbit, scroll to zoom, click a finish to select it and use **Fit room** to reset the camera. The near walls disappear as you orbit. The selected face uses green for whole pieces and amber for cuts. Frames and panels are schematic references. The preview shows the full specified tiling height. Check the visible top course under a suspended ceiling in **2D**.

For rooms with oblique walls, use a polygonal `boundary`. To finish a particular edge, use a numbered side such as `tiling Facing { room Bath side edge3 material Stone }`. To compare laying the flooring at 45° with laying it parallel to the slope, select **45°**, note the order, then choose **Align to wall → Side 3**. The perimeter clips each piece to the finished room outline, including concave corners and stair wells. Switch between 2D and 3D before applying to inspect the tapered pieces.

### Estimating an order

In **Bill of quantities**, set **Margin (%)** between 0 and 100. The default is 5% for m, m² and m³. Unit counts stay unchanged. Select **Prefer specified material waste** to replace the global margin wherever a material declares `waste`. The two allowances never add up. These session settings and the net quantities are recorded in the bill CSV. The SDK equivalent is `billOfQuantities(model, {})`. Omitting the second argument retains the original material-based calculation.

With the default layout, a full suspended ceiling at 2.90 m reduces the 20 cm top strip in the example above to 10 cm. Quantities still follow the specified tiling height. Review partial ceilings on site or in section.

By default, each separate cut piece uses a new tile. Optional reuse pairs full-length strips on the same face when both fit and retain opposite factory edges at the internal joints. Angled cuts require separate stock. If a recess splits a tile into disconnected pieces, each counts separately. The estimate includes the specified joint width and excludes saw kerf and pack sizes. If a contour or grid exceeds the clipping limits, Studio flags the surface and estimates its quantity by area.

The cut list shows stock before the margin. Studio applies the margin per bill line and floor, then rounds up to whole tiles. On a 2.80 m wide, 3 m high wall without openings, the format above needs three pieces across and three more for the top. With 5% reserve, order seven. The purchase area and cost use those seven whole tiles. The net area remains 8.40 m².

## Licensing packs

Licensing support is a prepared evidence pack for professional submission.

- Portuguese accessibility and dwelling screens use declared `@pt` evidence.
- Parcel, PDM, survey and field records support municipal and site review.
- Missing evidence stays missing. A passing subset still needs the remaining checks.
- Reports can be exported for the responsible professional to review and submit.

See [RFC 0012](../rfcs/0012-portugal.md) and the later Site and field RFCs. The professional who signs the submission remains responsible.

## Tool roles

The approved `.arq` project is the only source of truth. Each tool works from it or supplies evidence to it.

| Tool | Studio use | What it produces |
| --- | --- | --- |
| Arqon Studio | Author, compile, review, quantify, prepare licensing packs, convert selected IFC hosts | The approved `.arq` project and its exports |
| Codex | Generate, read, validate and propose against `.arq` | Drafts and proposals for review |
| Local IFC | Reference, alignment, conversion and revision comparison | Measured context |
| Archicad | BIM documentation and IFC coordination | Documentation from an IFC snapshot |
| SketchUp | Native .arq import or IFC visualisation | Presentation views |
| ZWCAD | 2D production and survey DXF preparation | Drawings and survey outlines |

Exchange steps, and the way each element maps to and from IFC and DXF, are in [docs/cad.md](cad.md). The SketchUp extension imports .arq snapshots. Arqon does not import SKP, Archicad or DWG files.

## Specialty packages

The studio can give architecture, structure, services and reusable components to different people and still compile one building.

Current release:

- sibling `.arq` files join through `import "Part.arq"`
- Studio **Project files** assembles, compiles and reviews the combined model
- `@study` can name a responsible person for a discipline, file or element
- a combined copy is a snapshot; carry any change approved there into the original part, then assemble again
- MCP still reads one complete expanded `.arq` file

See [team projects](studies.md) and [team review](team-review.md).

## What “validated” means

| Check | Meaning |
| --- | --- |
| Compile | Syntax, units, references and geometry are acceptable |
| Review proposal | The candidate compiles against the current revision |
| IFC conversion | The selected host compiles and keeps its GlobalId |
| Clash screen | Straight members overlap or clear under the current rules |
| Takeoff | Quantities were derived from the compiled model |
| Licensing screen | Declared evidence was checked against the current pack |
| Human approval | A responsible person accepted the change or the issue pack |

No single check replaces the others.

## Current release boundary

Already usable as a studio bridge:

- `.arq` as a readable project language, including explicit construction and sibling imports
- Studio review of plan, 3D, takeoff, quantities, studies, drawings and proposals
- English and Portuguese Studio interface
- Codex or another assistant through MCP or a copied prompt
- quantity maps from the compiled model
- Portuguese and site licensing screens with declared evidence
- local metric IFC as a reference, with selective wall and opening conversion
- IFC4 snapshots of authored geometry for tools that import IFC4, such as Archicad and some SketchUp editions
- DXF survey-boundary import, schematic plans, architectural sheets and reviewed 2D-to-BIM conversion
- team files, responsibilities, 3D measurements, north and solar studies
- experimental SketchUp, ZWCAD, Archicad, Revit and Blender extensions, at the status listed in the downloads catalogue

Still outside a finished native round-trip:

- full reconstruction of an arbitrary IFC, SKP, Archicad or DWG file as `.arq`
- treating a native CAD or BIM edit as issued until it is written back to `.arq`
- MCP expansion of unassembled `import` files
- automatic licensing approval

Use the language now for coordination, AI proposals, quantities, licensing preparation, drawings and reviewed exchange. The current tools are a studio bridge with a person still responsible for issue. Desktop acceptance of native pilots remains as recorded in each extension guide.

## Related guides

- [What Arqon is for](overview.md)
- [Project team guide](users.md)
- [Codex and AI](codex.md)
- [CAD and BIM exchange](cad.md)
- [Team projects and studies](studies.md)
- [Measurements](dimensions.md)
