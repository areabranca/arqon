# Arqon implementation plan

The [roadmap](ROADMAP.md) covers the longer term. This plan tracks one working milestone and its successor. At each handoff, record what passed, move incomplete work forward explicitly and update both files.

## v1.0.0-rc.18.87 · Tile layouts at any angle

[Tile layouts](docs/studio.md#adjusting-a-tile-layout) in Studio support signed angles and floor alignment to a finished wall. Review joints and cut pieces in plan, elevation and 3D. Applying a layout updates the draft, the cut list and the order with its purchase margin.

## v1.0.0-rc.18.86 · AI design refinement

[Refine a chosen alternative](docs/assistente-arquitetura.md#refinar-uma-alternativa) against its parent and the original source. Replay the two changes on B and the independent window change on C. Verify the budget reversal, the retained site declarations, the resolved clash and the study after reloading. The automated CLI test uses a local fixture. Validate live generation separately on an authorised project.

### Next · Field validation

Compare the four municipal profiles with anonymised files and dated maps. Test the IFC and analysis mapping with a structural engineer on an authorised example. Reconcile one real opening change against the engineer’s revised drawings and calculation results. Validate the ZWCAD kit on Windows with a disposable drawing.

## v1.0.0-rc.18.85 · AI architectural design assistant

[Compare the house studies](docs/assistente-arquitetura.md) using the same brief, price basis, parcel, terrain and supports. Verify that a change to the requested budget invalidates the reply. Try an offline reply before opting into local CLI integration.

## v1.0.0-rc.18.84 · Structural change impact

The [support comparison](docs/impacto-estrutural.md) checks an enlarged window against the architect’s baseline and a fixed optional IFC. Compare two alternative positions, inspect the beam and footing, and test a post displacement that preserves gross contact area while losing part of its original seat. The README and [overview](docs/overview.md) explain the primary goals and supporting studies.

## v1.0.0-rc.18.83 · Structural engineering coordination

[Structural IFC review](docs/coordination-ifc.md) covers the Workshop reference, explicit analytical relationships, a revision-bound CSV and local review requests. The example detects the supply duct at B1. Test the offline ZWCAD kit in CI to catch omissions before portal assembly.

## v1.0.0-rc.18.82 · Municipal planning rules

Review [four simulated municipal cases](docs/pdm.md) in Studio and compare the findings across the site, draft statement and area schedule. Check [project links](docs/studio-links.md) against a pre-existing draft. Compare the Portico revisions and review the [engineering handoff](docs/estruturas.md).

## v1.0.0-rc.18.81 · Portugal architecture licensing

The [licensing exercise](docs/licenciamento-pt.md) links the four editable drafts to a candidate revision. Compare dates, procedure, municipality, measurements and partial prices before applying the optional worksheet to the draft. The release checks HTTPS links both before the build and in the installed packages.

## v1.0.0-rc.18.80 · Terrain excavation and foundation earthworks

The [earthworks exercise](docs/terrain.md) tests partial coverage, sloping trenches, overlapping corners, net excavation and backfill. Compare the three Studio phases and the two net bill rows. The [Portugal review](docs/licenciamento-pt.md) distinguishes procedure dates, pending files and the December filing amendments.

## v1.0.0-rc.18.79 · Retaining wall foundations and drainage

The [wall details exercise](docs/terrain.md) checks two strip footings at a re-entrant corner, waterproofed faces, opposite drain directions, offset cover, quantities and IFC4 meshes. Review the second drain against the project cover target. Both drains need downstream connection and discharge review.

## v1.0.0-rc.18.78 · Advanced retaining walls

The [retaining wall exercise](docs/terrain.md) uses two walls at a recessed corner and a third wall with a return. Check the exposed height and both end minima, edit the profile in Studio and compare the net solids with IFC4 and quantities. A local wall must leave the opposite arm of the pad intact.

## v1.0.0-rc.18.77 · Multi-slope terrain grading

The [six-vertex exercise](docs/terrain.md) covers local and absolute elevations, a recess with two slope ratios and a retaining wall. Checks cover interpolation, reversing the boundary, cut and fill across zero, Studio edits and reopening the IFC4 triangles. The fixture uses synthetic survey data.

## v1.0.0-rc.18.76 · Advanced terrain grading

Replay the [L-shaped platform](docs/terrain.md). Verify the anchor, edge direction and signed slopes in Studio. Move a vertex, compare cut and fill, undo the move and reopen the IFC4 surface. Review the warning at the survey boundary.

## v1.0.0-rc.18.75 · Terrain grading and building pads

Run the [grading exercise](docs/terrain.md) and check the proposed TIN, wall profiles and separate volumes. Use [Studio search](docs/studio.md) to open the inspector directly. Compare the warning at the second level with the survey boundary.

## v1.0.0-rc.18.74 · Native TIN terrain

Replay [the native terrain example](docs/terrain.md). Verify the stored faces, both sets of lines, the common area and the IFC4 annotations. Compare shared TIN proposals with retained grid proposals.

## v1.0.0-rc.18.73 · DXF terrain contours and breaklines

Replay [the DXF example](docs/topography.md) in sampled grid mode. Check control residuals, missing coverage and line deviations after resampling.

## v1.0.0-rc.18.72 · Survey import and terrain reconciliation

Replay [the two-epoch example](docs/topography.md). Verify gaps, preview revisions, proposed levels and buried services. A surveyed field case with independent controls is pending.

## v1.0.0-rc.18.71 · Terrain and buried service coordination

Replay [the Supply and Grille edits](docs/terrain.md). Confirm the two remaining conflicts, open IFC meshes and separate earthwork quantities. A surveyed field case is still pending.

## v1.0.0-rc.18.70 · Foundation waterproofing and perimeter drainage

Replay [the membrane and port exercise](docs/perimeter.md). Check the joint quantity, drain fall, chamber face, downstream blockages and IFC solids. Product and drainage approval remain pending.

## v1.0.0-rc.18.69 · Foundation and service openings

Replay [the EastBore exercise](docs/foundations.md) in Studio. Compare connectivity, net volumes, IFC voids and the MCP report. Keep office validation pending.

## v1.0.0-rc.18.68 · Ventilated crawl spaces

Replay the [blocked passage and outlet](docs/crawlspace.md). Check source links, Explorer selection, IFC segments and the website examples.

## v1.0.0-rc.18.67 · WC extraction and mechanical ventilation

Replay the [three air networks](docs/ventilation.md) and review flow, access and routing separately. Office validation, physical transfer openings, port connectivity and pressure losses remain pending.

## v1.0.0-rc.18.66 · Native service routing and rainwater downpipes

Replay [Downpipes.arq](docs/routing.md). Review all three drops, verify port-to-port lengths and compare the blocked inlet with the blocked overflow. Retain the clearance, host and identity through Studio and IFC. Layer-specific cavities, automatic sleeves, terrain cover and desktop validation remain pending.

## v1.0.0-rc.18.65 · Native physical elements

Use the [migration guide](docs/native-elements.md) and [directive inventory](docs/directives.md). Preserve roof cuts, opening hosts, gate exclusions, IFC and DXF. Keep valid projects readable and review remaining comment dependencies explicitly. Desktop validation remains pending.

## v1.0.0-rc.18.64 · Architectural quality intelligence

Replay the [three options](docs/quality.md) in Studio and MCP. Check that C has the shortest entrance to kitchen route and still crosses the living room. Missing garage evidence must remain unknown. Preserve approval A. Site privacy, actual daylight, accessible paths and desktop Archicad validation remain open.

## v1.0.0-rc.18.63 · Briefing, design alternatives and approvals

Replay [the briefing case](docs/briefing.md). Check that A stays approved while C is latest. Verify the small office in B, the 20 m² reduction in C and the unresolved privacy check. Compare the same case through the packaged MCP and Studio. A local decision record requires a presentation. Live LegUp authentication and desktop Archicad checks remain pending.

## v1.0.0-rc.18.62 · Decision impact and LegUp

Replay the [decision study](docs/decision-impact.md) in Studio and compare the same archived LegUp versions. Accept only the window change. Check five affected drawings, the unaffected outlet plan and matching task keys. LegUp owns automatic version creation. Test stale decisions and incomplete evidence locally before connecting a live service.

## v1.0.0-rc.18.61 · Archicad round-trip reliability

Follow the [opening pilot](extensions/archicad/README.md#rc1861-round-trip-pilot). The simulator exercises ten changes per opening, alternating directions, interruption and replay. The report checks local evidence consistency. Run the Windows build and repeat on an authorized working copy. Verify actual reopen, Undo, unrelated settings, duplicate counts and architect review before expanding native writes.

## v1.0.0-rc.18.60 · Site walls and fences

Replay [the four boundary runs](docs/site-walls.md). Compare gate clear widths, posts, stepped grades, footing volume and the Silt/Main clash with the IFC and DXF exports. Run the [garden opening study](docs/architectural-intelligence.md) to compare a model change with unverified review prompts.

## v1.0.0-rc.18.59 · Stormwater chambers and gullies

Replay the [courtyard study](docs/gullies.md). Check roof and site loads separately, compare pipe ends to chamber ports and verify grate blockage and overflow. Independent survey, grate interception capacity and office details remain pending.

## v1.0.0-rc.18.58 · Skylights and roof openings

Replay the [skylight study](docs/skylights.md). Flat, sloped, paired, unfilled and single-layer cases passed IFC and DXF checks. Keep detailed flow diversion, coplanar face crossings and structural and supplier review open.

## v1.0.0-rc.18.57 · Insulated shutter boxes and façade continuity

Replay the [box study](docs/insulated-box.md) and compare the unlined recess, reduced front insulation, obstructed panel and jamb interference. Ten IFC/DXF variants passed exchange checks. Keep supplier comparison, usable access and thermal review open.

## v1.0.0-rc.18.56 · Shutter boxes and sill drainage

Replay the [sill study](docs/sill-drainage.md). IFC and DXF checks passed for four orientations, open and closed curtains, a steeper slope, a deliberate clash and a single leaf. The double wall still loses 80 mm of EPS at the recess. Supplier and office comparison remain pending.

## v1.0.0-rc.18.55 · Façade openings and frame placement

Replay the [placement study](docs/placement.md) in Studio, sections and IFC. Compare two equivalent face references, moving the frame, folded flashing and shutter interference. An approved office detail is still required for field comparison.

## v1.0.0-rc.18.54 · Frame junctions and openings

Replay the [framed window](docs/frame-junctions.md) with a short lintel, a raised lintel, reduced EPS, a missing head return and a member face outside tolerance. Confirm the IFC dimensions and the section profiles. Independent office drawing comparison remains pending.

## v1.0.0-rc.18.53 · Framed construction and masonry infill

Compare [the pilot](docs/masonry.md) in Studio, MCP and IFC. Verify 12.50 and 11.95 m² per leaf and 16.20 m² of exterior EPS. Office review remains pending.

## v1.0.0-rc.18.52 · Rainfall scenarios and hydraulic screening

Replay the [Twin rainfall study](docs/rainfall.md). The three numerical fixtures and independent file checks passed. Site classification and professional hydraulic review remain pending.

## v1.0.0-rc.18.51 · Stormwater networks and overflows

Replay the [three scenarios](docs/stormwater.md) in Studio and MCP. Independent IFC and DXF file checks passed. The example uses synthetic rainfall. Office CAD and hydraulic review are pending.

## v1.0.0-rc.18.50 · Multi-plane roofs and catchments

Replay the [two-basin example](docs/catchments.md). Removing outlet 6 isolates 18 m². The IFC and DXF file checks passed for both variants. An independent office plan comparison is pending.

## v1.0.0-rc.18.49 · Roof slopes and drainage

Replay the [terrace study](docs/drainage.md) in Studio and MCP. Both IFC exports and 12 vertical and plan sheets per case passed independent file checks. Office CAD import remains pending.

## v1.0.0-rc.18.48 · Building envelope and waterproofing

Replay the [waterproofing study](docs/waterproofing.md). Check the gap and repair in Studio and MCP. The independent file check reconciled 13 IFC solids and 12 sections. Office CAD comparison is pending.

## v1.0.0-rc.18.47 · Construction configuration and Studio visualization

Use the [mixed-system example](docs/construction-studio.md) to check overrides, local presets, Undo and view switching.

## v1.0.0-rc.18.46 · Architectural assembly sections

Reproduce [44 sheets and four studies](docs/sections.md). Compare the threshold overlap and check a shifted section in CAD. Independent desktop review is pending.

## v1.0.0-rc.18.45 · Construction detail exchange and validation

Reproduce the [IFC and DXF checks](docs/detail-exchange.md), including a shifted profile. Keep external office validation pending.


## v1.0.0-rc.18.44 · Authored construction details and insulation returns

Reproduce the [nine-piece example](docs/returns.md), the blocked threshold and an undoable head return. Archive the source diff and exported review.


## v1.0.0-rc.18.43 · Architectural junctions and thermal continuity

Use the [Patio review](docs/thermal.md) to check L, T and cross grouping, material roles, jambs, heads, thresholds, sills, slab edges and flat roofs. Trace the pending review back to the source version. Keep calculated heat flow and office approval outside this geometric review.


## v1.0.0-rc.18.42 · Bearing areas and construction details

Compare the [Portico bearing study](docs/bearings.md) across the six systems. Check partial and missed seats, slab holes, overlapping supports, centre offsets and the section scales. Physical print calibration and office review remain open.

### Follow-up · RC.18.43 Junction detailing

Compare vertical returns, insulation gaps, corners and opening interfaces against office sections. Keep proposed fixes separate from the authored geometry.

## v1.0.0-rc.18.41 · Structural connections and supports

Review the [Portico study](docs/supports.md) on all six systems. Test the missing east post, shifted footing, mixed junction and slab void. Keep support capacity and buildable joint details open.

### Follow-up · RC.18.42 Bearing areas and details

Measure overlapping faces and eccentric seats. Compare individual junction sections against supplied office details before considering quantities or connection specifications.

## v1.0.0-rc.18.40 · Structural systems and physical construction modelling

Compare [six exterior wall studies](docs/physical.md) on Cedar. Keep the two floors and eight walls, test opening cuts, inspect isolated members and compare the same camera in Cycles. Support design and field validation remain open.

### Follow-up · RC.18.41 Connections and supports

Review corners, wall-to-slab and wall-to-roof supports, discontinuities and opening details against office evidence before introducing take-offs.

## v1.0.0-rc.18.39 · Construction details and exterior visualisation

Check [section sheets and AI comparisons](docs/junctions.md) on Cedar and Sills. Compare slab projections, frame locations and roof edges against office details when available.

### Follow-up · RC.18.40 Structural systems

Model individual framing members, support conditions and opening reinforcement. Keep physical validation pending until reviewed.

## v1.0.0-rc.18.38 · Architectural exteriors and construction systems

Compare [three facade variants](docs/facades.md) of Cedar with the same camera. Check storeys, openings, outside and inside materials, near-grade vegetation and fixed verticals.


## v1.0.0-rc.18.37 · Generative rendering and office pilot

Run the [guided comparison and printable estimate](docs/generative.md). Replay Lounge with the demo catalogue. Verify protected pixels, drift warnings and rejection of stale source or prices.

### Deferred · Office field validation

Compare a permitted Leg-Up export with supplier dimensions, swatches and photographs. Ask an independent reviewer to record false positives and missed changes. Real client data and professional approval remain pending.

## v1.0.0-rc.18.36 · Material calibration and Areabranca catalogue

Check the [calibrated review](docs/codex.md#calibrated-review-and-local-catalogue) using fictional catalogue prices. Compare masked output and verify the untouched Cycles reference. Check Studio placement, missing prices and duplicate identifiers.


## v1.0.0-rc.18.35 · Photorealistic interiors and asset library

Render Lounge twice with the same Salon camera, furnished and empty. Check the architectural hash, separate placement hash, portable glTF round trip and Studio settings. Use the [library instructions](docs/codex.md#interior-rendering-and-asset-library). Photographic calibration and live supplier data remain open.

### RC.18.36 handoff

Collect an authorized photo, measured finishes, supplier IDs and a Leg-Up sample. Compare colour, scale, camera pose and shadows before making client-facing claims.

## v1.0.0-rc.18.34 · Multi-storey rendering and material intelligence

Replay the [Cedar garden recipe](docs/codex.md#whole-buildings-and-finishes) and compare clay, colour and depth at one camera. Check the basement, two flights and flat roof in materials.arq. Keep the independent office trial pending.

### RC.18.35 handoff

Evaluate measured finishes, furniture placement and lighting against an authorized reference photograph and fixed camera. Track modelling omissions separately from shading errors.

## v1.0.0-rc.18.33 · Rendering and visual review

Run the [camera examples](docs/codex.md#render-a-single-arq-file) with Blender 4.3. Check one interior, an exterior, the same façade in clay and a depth pass. Compare the geometry hash for the same selected floor. Test the portal settings and local split view. Keep the office trial pending.

### RC.18.34 handoff

Check levels, stairs, conventional fills and automatic geometry coverage before attempting presentation of complete buildings.

## v1.0.0-rc.18.32 · Office pilot and import reconciliation

Repeat the [RC.18.31 Windows build](https://github.com/areabranca/arqon/actions/runs/52383085710) on this revision. Follow the [office checklist](extensions/archicad/README.md#office-reconciliation) and check an authorized Leg-Up export and private PLN. The synthetic fixture exercises five walls and nineteen layer instances. Review the [Codex PNG preview](docs/codex.md#render-a-single-arq-file) against Connections in Studio.

## v1.0.0-rc.18.31 · Desktop validation and Leg-Up export adapter

The [RC.18.30 Windows workflow](https://github.com/areabranca/arqon/actions/runs/52382097037) passed. Repeat for this revision and follow the [three desktop observations](extensions/archicad/README.md#desktop-validation). Compare the example field mapping with a permitted export. Verify library portability, exact paths, visual geometry and retained attributes in a disposable copy. The mock cannot establish desktop acceptance.

## v1.0.0-rc.18.30 · Leg-Up and Areabranca templates

Run the [local project pilot](extensions/archicad/README.md#leg-up-and-areabranca-templates). Verify a private office seed, project path, library UIDs and surfaces on Windows. The simulator covers local exports and the first wall handoff. Test the previous opening workflow separately after importing.

## v1.0.0-rc.18.29 · Bidirectional synchronization and MCP

The [Windows build on 22cfa5d](https://github.com/areabranca/arqon/actions/runs/52284202226) passed. Repeat for this revision and follow the [opening sync pilot](extensions/archicad/README.md#bidirectional-opening-synchronization). Confirm original and updated GUIDs, library settings, cancellation, stale input, conflict decisions, Undo and latency. The simulator does not establish desktop acceptance.

## v1.0.0-rc.18.28 · Parametric GDL objects

The [RC.18.27 Windows build](https://github.com/areabranca/arqon/actions/runs/52268434316) passed. Repeat for this revision and follow the [GDL checklist](extensions/archicad/README.md#parametric-gdl-slat-screens). Check the embedded library entry, two footprints, surface names, manual gap change, GUIDs and Undo. Portable tests cannot establish GDL execution in Archicad.

## v1.0.0-rc.18.27 · Native slabs, roofs and zones

The [RC.18.26 Windows build](https://github.com/areabranca/arqon/actions/runs/52266754552) passed. Repeat for this revision and follow the [surface checklist](extensions/archicad/README.md#native-slabs-roofs-and-zones). Check slab holes, projected areas, roof intersections, zone stamps, receipt GUIDs and Undo in a disposable copy. The synthetic 15-room case is a converter test.

## v1.0.0-rc.18.26 · Native doors and windows

The [RC.18.25 Windows build](https://github.com/areabranca/arqon/actions/runs/52263136304) passed. Repeat for this revision and follow the [opening checklist](extensions/archicad/README.md#native-doors-and-windows). Confirm host orientation, single-leaf defaults, sill levels, receipt integrity, repeat rejection and Undo in a disposable copy. The synthetic pilot does not establish desktop acceptance.

## v1.0.0-rc.18.25 · Native walls and assemblies

The [RC.18.24 Windows build](https://github.com/areabranca/arqon/actions/runs/52261542862) passed. Repeat for this revision and follow the [native wall checklist](extensions/archicad/README.md#native-walls-and-assemblies). Test template matches, orientation, conflicts, GUID stability and separate attribute and wall operations. The 35-wall synthetic conversion does not establish desktop acceptance.

## v1.0.0-rc.18.24 · Native Archicad 30 pilot

Run npm run build:archicad and the Windows workflow. The [pilot guide](extensions/archicad/README.md#windows-pilot) covers the development artifact, status query and two-wall test. Capture connection and geometry reports and independently verify Undo, active document identity, selection changes and UI responsiveness. Simulator success does not close desktop acceptance. Retain the IFC workflow independently.

## v1.0.0-rc.18.23 · Cross-application synchronization

Run npm run build:zwcad and try DXF → Sync → Demo. Follow the [controlled update checklist](extensions/zwcad/README.md#sync) on ZWCAD 2024 Standard. Check document identity, one changed handle, manual edits between review and acceptance, Undo and a new export before recording a checkpoint. Native execution and the printed drawing pilot remain open.

## v1.0.0-rc.18.22 · Architectural drawings

Review the [sheet checklist](docs/cad.md#architectural-drawings) using physical.arq and connections.arq. Check a printed control length at actual size, open DXF in ZWCAD 2024 Standard and compare against an independently measured project before production use.

## v1.0.0-rc.18.21 · Intelligent 2D-to-BIM conversion

Test the [conversion fixture](examples/conversion.dxf) against the [review checklist](docs/cad.md#review-a-2d-plan). Keep the original DWG and project unchanged. Test real drawings separately for false positives, missed hosts and inferred room boundaries before expanding recognition. Windows validation remains open.

## v1.0.0-rc.18.20 · ZWCAD MCP and live selection review

Run `npm run build:zwcad`. The [kit guide](extensions/zwcad/README.md) includes the offline demo, opt-in file channel, Codex registration and Windows checks. Capture actual event delivery, latency, expiry and stop behavior before desktop acceptance. No model write tool is enabled.

## v1.0.0-rc.18.19 · Arqon for ZWCAD 2024 Standard

Run `npm run build:zwcad`. Follow the [LISP guide](extensions/zwcad/README.md) in a disposable drawing. Verify the 6000 and 4000 mm outlines, layer classification, DXF and compiled Bridge candidate. Desktop acceptance remains pending.

## v1.0.0-rc.18.18 · CAD 2D and DXF interoperability

Run `npm test` and `npm run check:contracts`. Exercise [CAD exchange](docs/cad.md#zwcad) with Connections.arq and a text DXF. Validate the output independently and record unsupported entities. The Site importer remains separate.

## v1.0.0-rc.18.17 · Studio modernization and automated deployment

Exercise the panel controls, Alt+K and project switching in both languages on desktop and mobile. Verify the standalone HTML and simulated deployment with `npm run build:studio` and `node tools/check-studio-deploy.mjs`. Complete [cPanel setup and first live verification](docs/studio-deploy.md) separately.

## v1.0.0-rc.18.16 · Live BIM connectivity and Archicad MCP

Run `npm run build:archicad` for the local JSON simulator, revision comparisons, cancellation and compiled wall proposals. Run the native helper tests and follow [Windows acceptance](extensions/archicad/README.md) before relying on desktop behavior. MCP has no apply tool.

### Parallel work · Archicad Windows pilot

Measure UI latency, test duplicate projects and stale selection handling, and record confirmation and Undo on Archicad 30. Evaluate stronger document identity before expanding edits.

## v1.0.0-rc.18.15 · create-arqon and developer onboarding

Run `npm run build:starters` to validate all six starters and create the owner kit. Follow [distribution](docs/distribution.md) for the first npm submission and Bridge trust binding. Public npm create and live OIDC still require owner validation.

## v1.0.0-rc.18.14 · Arqon Bridge

Run `npm run build:bridge` then `node tools/publish-rc.mjs --bridge --dry-run`. The [Bridge guide](packages/bridge/README.md) covers scoped revisions, supported transforms, CLI use and owner staging. Fixtures cover all four applications. Desktop interoperability and automatic model updates remain outside this release.

## v1.0.0-rc.18.13 · Advanced MCP and AI Project Intelligence

Run `npm run build:codex` to validate the eight tools against the bundled compiler. The five-file team example covers parameterized imports. Keep proposals single-file until review can map a change back to each owner and source.

## v1.0.0-rc.18.12 · Arqon for Codex

[Install the plugin](extensions/codex/README.md). Verify the local marketplace, nine workflows and revision checks. Next evaluate targeted MCP reports, context limits and multi-file inputs. Desktop and professional workflow reviews remain open.

## v1.0.0-rc.18.11 · Arqon for Blender

[Install and test](extensions/blender/README.md). Linux headless validation covers eight element kinds, wall cut volumes and persistence. Check desktop preferences and Node discovery on Windows and macOS. Next test cross-application revision comparison on complete matching selections before enabling updates.

## v1.0.0-rc.18.10 · Arqon for Revit

[Revit 2027 developer kit](extensions/revit/README.md). Check registration, families, native geometry, selection identity and undo on a disposable Windows project before promoting a binary. Next implement a Blender Python adapter against the same level profile (RC.18.11).

## v1.0.0-rc.18.9 · Archicad 30 Windows developer preview

[Build and acceptance checklist](extensions/archicad/README.md). Run the Windows job, verify GUIDs and undo in a disposable project and obtain registered IDs before publishing an APX. Validate the [wall profile](packages/bridge/README.md) with a Revit C# adapter next (RC.18.10), then Blender Python (RC.18.11). Preserve the distinction between projections and complete revisions.

## v1.0.0-rc.18.8.1 · Extension distribution and developer portal

[Distribution guide](docs/portal.md). Deploy the website bundle, check the published installer hashes and complete the desktop acceptance checks before enabling stable channels. Next, target Archicad 30 on Windows.

## v1.0.0-rc.18.8 · Bridge and SketchUp export

[Bridge](packages/bridge/README.md) and [SketchUp](extensions/sketchup/README.md) share a versioned exchange format. Check the unsigned build on Windows. Next, target Archicad 30 on Windows for GUID and property mapping, followed by native authoring. Live synchronisation remains future work.

## v1.0.0-rc.18.7 · Arqon for SketchUp

[Install and test the importer](extensions/sketchup/README.md). Validate the unsigned RBZ in SketchUp Desktop on Windows and macOS before distribution. Next, scope classification and reviewed export of supported native elements.

## v1.0.0-rc.18.6 · Developer ecosystem and adoption

[Developer tools](docs/developers.md) include a local VSIX, CLI formatter, scoped starter package and shareable playground snapshots. Verify the starter package on npm after first publication and test the extension in a desktop workspace before Marketplace distribution. Next, resume interactive design and persistent constraints.

## v1.0.0-rc.18.5 · Documentation and interactive playground

[Build and deploy the site](site/README.md). Verify the hosted examples and AI reference after deployment. Next, resume interactive design and persistent constraints.

## v1.0.0-rc.18.4 · Browser viewer release

[Release the matching core and viewer](docs/distribution.md). Approve core first, then stage and approve the viewer separately. Verify both public downloads before announcing availability. Next, document the integrations in a playground and resume persistent design constraints.

## v1.0.0-rc.18.3 · npm publishing reliability

[Stage and verify](docs/distribution.md) the core after manual npm approval. Inspect the version page for README rendering. Keep the viewer under independent review before its first submission. Next, resume persistent design constraints.

## v1.0.0-rc.18.2 · Developer experience and npm distribution

[Release procedure](docs/distribution.md). Verify the README against the packed SDK. Publish core through the protected npm environment and inspect provenance. Review the browser candidate separately before its first publication. Next, resume persistent design constraints and independent geometry checks.

## v1.0.0-rc.18.1 · Package distribution

[Verify and publish the candidate](docs/distribution.md). The maintainer controls the first npm publication. Keep the viewer private until its API and browser compatibility have been reviewed. Continue the RC.18 geometry checks independently.

## v1.0.0-rc.18 · Direct viewport editing and geometric precision

[Replay direct edits and measured junction fits](rfcs/0047-viewport.md). The optional fit removed the 13 measured overlaps while keeping 616 IDs. Next, inspect joint continuity in an independent authoring application, test persistent constraints across multiple edits and extend swing checks to furniture and other doors.

## v1.0.0-rc.17 · Wall editing and operational checks

[Replay the handle edits, swing warning, rainwater matching and pair comparisons](rfcs/0046-operation.md). The 13 export overlaps remain open. Next, inspect the four largest junctions against source precision, extend clearance checks to full volumes and validate fittings and flow direction. Seek an independent authoring review before release.

## v1.0.0-rc.16 · Parametric architectural authoring

[Replay the patio and authoring checks](rfcs/0045-parametric.md). Next, test direct manipulation of wall endpoints and hosted openings, swing clearance checks and roof drainage connections. Revisit the 13 public-model review pairs.

## v1.0.0-rc.15 · Architectural connections and hosted elements

[Replay the T junction, hosted openings and roof studies](rfcs/0044-connections.md). Next, check angled junctions, extend trimming to compound roofs and verify the hosted elements in an independent authoring application. The public-model intersections still require review.

## v1.0.0-rc.14 · Architectural intersections and construction detailing

[Replay the workshop and recovery trials](rfcs/0043-detailing.md). Next, investigate the 13 flagged pairs, test T junctions between separate runs and check hosted IFC door and window exchange on curved walls.

## v1.0.0-rc.13 · Advanced architectural geometry

[Replay the pavilion and IFC profile checks](rfcs/0042-forms.md). Next, check intersections between profiled and conventional walls, reconcile the remaining 326 walls by cause and compare section drawings with an independent authoring application.

## v1.0.0-rc.12 · Large projects and visual coordination

[Replay the visual coordination pilot](rfcs/0041-visual.md). Next, verify BCF viewpoints in independent clients, measure large multi-file projects and investigate non-rectangular reference walls.

## v1.0.0-rc.11 · Whole-building coordination

[Replay the building trial](rfcs/0040-building.md). Next, investigate blocked basement geometry, compare additional conversion orders and test issue exchange with an independent BCF client.

## v1.0.0-rc.10 · Adjacent storeys and coordination

[Replay the adjacent pairs and the team proposal](rfcs/0039-adjacent.md). For the next pilot, verify one complete multi-storey reference with external reviewers, including wall offsets, unsupported openings and discipline handoffs.

## v1.0.0-rc.9.3 · Reusable components and multidisciplinary ownership

[Replay the team review](docs/team-review.md). Compare a shared edit and one local override, then confirm who owns the affected declarations. Next, reconcile adjacent storeys in RC.10.

## v1.0.0-rc.9.2 · Interactive measurements

[Replay the beam check](docs/dimensions.md). Verify snapping, reloading, constraint alerts and unavailable anchors. Next, evaluate component reuse and source ownership before adjacent-storey reconciliation.

## v1.0.0-rc.9.1 · Team projects and design studies

[Replay the five-file workshop](docs/studies.md). Check a changed part in Vite, confirm source attribution, compare summer and winter shadows, and review entered axial forces with a structural specialist. RC.10 remains focused on adjacent-storey reconciliation.

## v1.0.0-rc.9 · Whole-storey reconciliation

[Replay the six storey trials](rfcs/0031-storey.md). Of 879 displayed walls, 504 converted, four collided and 371 remained outside the candidate catalog. Next, classify unsupported shapes, test adjacent floors together and identify competing height proposals before applying them. Verify combined quantities with an independent reader and retain unresolved items in the report.

## v1.0.0-rc.8 · Model alignment and conflict resolution

[Replay the alignment and clearance checks](rfcs/0030-alignment.md). The single-host screen covered 508 wall candidates. Combined conversions still need junction and clearance review. For RC.9, test one complete storey in batches, report collisions between proposals and reconcile the resulting per-host and total volumes against an independent IFC reader.

## v1.0.0-rc.7 · User-supplied IFC references

[Replay local import and revision review](rfcs/0029-user-ifc.md). Verify the authored subset independently and check that stale references require reconnection. For RC.8, compare horizontal origins and level offsets, explain blocked wall bases and preview resolution per changed host before applying edits. Keep the existing lower-storey check until tested against reviewed construction details.

## v1.0.0-rc.6 · Selective IFC authoring

[Replay the two-host pilot](rfcs/0028-selective.md). Test 468 hosts individually, inspect inferred opening matches, check geometry after a reviewed window change and reopen both revisions in FreeCAD. The next milestone should decouple the reference from this dataset, let users map storeys explicitly and check stale references before conversion.

## v1.0.0-rc.5 · Opening conventions and authoring exchange

[Reproduce the IFC reference and FreeCAD checks](rfcs/0027-openings.md). Of 84 flagged areas, 82 match the schedule dimensions and two have invalid dimensions. Next, map selected reference elements to editable wall and opening declarations by GlobalId. Check duplicates and prevent double counting before extending the pilot. Confirm measurement conventions with a professional reviewer.

## v1.0.0-rc.4 · Building envelope and quantity reconciliation

[Replay the envelope checks](rfcs/0026-envelope.md). Compare the authored example with its IFC meshes and screen the public source schedule separately. For RC.5, resolve the 84 flagged opening areas by measurement convention, review excluded meshes and compare a representative floor with an independent authoring application. Professional sign-off remains pending.

## v1.0.0-rc.3 · Explicit construction

[Replay the physical checks](rfcs/0025-construction.md). RC.3 removes artificial geometry from the space study and checks separate source-derived wall and panel fixtures. The illustrative office covers junctions, hosted openings and material volumes. Next, reconcile the complete envelope, multiple slabs, detailed fills and parcel calculations with an independent reviewer.

## v1.0.0-rc.2 · Public residential evaluation

[Replay the Schependomlaan comparison](rfcs/0024-residential.md). Studio and the reopened IFC matched all 100 space footprints within the study criteria. A separate simulation checks an AI-proposed duct adjustment. Next, separate space boundaries from automatic walls, map actual partitions and openings, and verify exchange in an independent authoring application. The professional pilot remains open.

## v1.0.0-rc.1 · Release candidate

**Implemented.** [Reproduce the candidate](rfcs/0023-release-candidate.md). Contract checks, project replay and an AI edit through IFC export run during release verification. Browser measurements cover synthetic grids up to 1,000 rooms.

## Before stable 1.0

- Run an external project on target hardware and compare native and browser behavior. Record rendering, editing and exchange issues.
- Reconcile independent survey, current municipal evidence, drawings, quantities and IFC with professional reviewers. The public simulation is still blocked.
- Review package contents, release notes and checksums. Decide on publication separately.

## v0.9.9 · Language stabilization

**Implemented in alpha.** Check [edition 1](rfcs/0021-language.md), [migration fixtures and compilation timings](rfcs/0022-migration.md). Run `npm run verify:release` for native and WASM replay, generated types, Studio and installed-package checks.

## v0.9.8 · Field readiness and release checks

**Public workflow implemented.** [Reproduce the blocked case](rfcs/0020-readiness.md) in Studio and the packaged CLI. Check changed evidence, comparison revisions, decision order and redacted exports. A real survey, current matching municipal extract and independently verified professional declarations are outstanding. Before v1.0, freeze public contracts, document migrations and replay old projects from a clean checkout.

## v0.9.7 · Independent field calculation checks

**Public-data pilot completed.** [Reproduce the 37 checks](rfcs/0019-validation.md) and run [regressions](tests/validation.test.ts). A simulated discrepancy must return exit 2. A matching calculation must preserve the returned decision. The authorized site survey, current matching municipal extract and independent professional comparison remain open.

## v0.9.6 · Geographic evidence and professional review

**Implemented in alpha.1 with public vectors and a simulated survey.** Reproduce the [historical edition conflict](rfcs/0018-field.md) and [review tests](tests/field.test.ts).

## v0.9.5 · Survey reconciliation

**Implemented in alpha.1 with simulated evidence.** [Reproduce both studies](rfcs/0017-survey.md) and run [survey regressions](tests/survey.test.ts). Field verification remains outstanding.

## v0.9.4 · Geographic evidence

**Implemented in alpha.1.** The [DGT study](rfcs/0016-geography.md) compares a public cadastral record against independently projected geometry. Verify [coordinate, clipping and exchange regressions](tests/geography.test.ts). The municipality's sheet 153-2 provides visual context only.

## v0.9.3 · Santa Maria da Feira municipal pilot

**Implemented in alpha.1 with simulated parcels.** See [the pilot](rfcs/0015-feira.md) and [regressions](tests/feira.test.ts). Keep user targets separate from the dated municipal package. Preserve scope gaps in both report formats.

## v0.9.2 · Land parcels and planning calculations

**Implemented in alpha.1.** Compare [the hand calculation](rfcs/0014-planning.md) with [regression cases](tests/planning.test.ts). Both studies retain the same declared limits. The second reduces the ground floor by 8 m².

## v0.9.1 · Accessibility in new dwellings

**Implemented in alpha.1.** See [RFC 0013](rfcs/0013-accessibility.md). Exercise the two-storey study, test thresholds and alternative access, and compare the exported evidence with the saved source.

## v0.9 · Portugal licensing pilot

**Implemented in alpha.1.** See the [PT guide](rfcs/0012-portugal.md) and [tests](tests/portugal.test.ts).

- Screen selected corridor and door dimensions with explicit assumptions and dated national references.
- Recheck boundary values and the short-segment exception. Preserve missing evidence and professional review after correction.
- Keep municipality-specific checks and broader licensing decisions outside this pilot.

## v0.8 · Discipline coordination

**Implemented in alpha.1.** See the [coordination guide](rfcs/0011-coordination.md) and [tests](tests/coordination.test.ts).

- Inspect structural and service layers, identify the clash, compare a vertical alternative and approve or undo it.
- Reopen the IFC pair independently and verify that the original issue selects both elements. Confirm that the resolved pair clears.
- Leave connected routes, fittings and engineering checks for further work.

## v0.7 · BIM exchange

**Implemented in alpha.1.** See the [IFC contract](rfcs/0010-ifc.md) and [export tests](tests/ifc.test.ts).

- Export single and multiple storeys through Studio, the CLI and the TypeScript SDK.
- Compare Studios before and after the East resize. Validate walls, openings and storeys in an independent reader and check an IDS requirement and BCF selection.
- Test commercial imports separately before claiming native compatibility.

## v0.6 · Reviewable AI changes

**Implemented in alpha.1.** See the [review contract](rfcs/0009-review.md) and [regression tests](tests/review.test.ts).

- Compare a revision-bound proposal in Studio before approving one undoable edit.
- Exercise the read-only MCP tools and reject stale edits, duplicate targets and invalid geometry.
- Check Studios for the dependent window change and Courtyard for a partition transfer that preserves the combined area.
- Keep free-form reasoning with an external client. The built-in examples run locally.

## v0.5.1 · Direct room editing

**Implemented in alpha.1.** See the [edit contract](rfcs/0008-room-edits.md) and [tests](tests/room-edit.test.ts).

- Set metre values in the inspector or manipulate the projected room footprint in plan and 3D.
- Compile a source proposal before applying it as one undoable edit. Preserve literal units, expressions, comments and other instances.
- Verify that moving East into West rejects the edit and leaves the saved source unchanged. Check cancellation, undo, redo and reopening.
- Keep shared definitions, polygon geometry and opening parameters in the source editor for now.

## v0.5.0 · Arqon Studio

**Implemented in alpha.1.** See the [Studio guide](studio/README.md) and [navigation and placement tests](tests/studio.test.ts).

- React and Monaco live in the Studio app. The core runtime retains its existing public API and IR 4.
- The editor links a selected opening to its instance or shared definition. Generated walls fall back to their owning room where possible.
- Valid edits update the original viewer. Invalid edits retain the last good model and pause exports.
- The library inserts an undoable placement. Save and reopen the .arq source to transfer a project. Browser storage restores the active draft.
- Check keyboard navigation, the local HTML build and the responsive layout alongside the automated checks.

## v1.0 · Stable public contracts

**Proposed next milestone.** Specify the compatibility policy for syntax, element IDs, IR, rule packs and SDK. Test migration and reproduce a reviewed project, IFC and dated evidence report from a clean checkout.

## Release checklist

- Run the [development commands](README.md#develop) from a clean install. Check generated contracts, native Rust tests, strict types, the WASM build and runtime tests.
- Install the packed module outside the repository. Verify declarations and runtime behavior together.
- Smoke-test the served 3D viewer and offline HTML. Check floor selection, an invalid edit, quantities and CSV output.
- Verify the upgrade patch against the preceding source archive. Compare the patched tree with the new archive.
- Review the diff, update the roadmap status and release notes, then tag and publish only after maintainer approval.
