# Arqon roadmap

Arqon aims to let architects, engineers and AI tools work on the same reviewable building description. The browser should show how a proposed change affects geometry, quantities and other disciplines before anyone accepts it.

Reducing the architect’s AI credit use is a primary goal across milestones. For a repeatable [design study](docs/assistente-arquitetura.md#poupar-créditos-de-ia), track generation requests and retries separately from local checks. Compare reported credits for equivalent tasks when usage data is available. Preserve the same project evidence and verification coverage.

See the [implementation plan](PLAN.md) for the next tasks and checks. Versions after v1.0.0-rc.18.87 are proposals. Sequence depends on the evidence at each milestone.

## Implemented in the source tree

| Version     | Capability                                                                               |
| ----------- | ---------------------------------------------------------------------------------------- |
| 0.1–0.2     | Compile text into spaces, walls and openings. Inspect the result in 3D                   |
| 0.3         | Use expressions, storeys, slabs and stairs                                               |
| 0.4.0–0.4.1 | Model polygons and independent walls. Assign materials and export quantities and costs   |
| 0.4.2–0.4.3 | Use strict TypeScript and generate IR contracts and JSON validation from Rust            |
| 0.4.4 alpha | Query a compiled project, inspect direct relationships and calculate with typed SI units |
| 0.4.5 alpha | Import typed .arq modules in Vite and refresh the 3D preview after source edits          |
| 0.4.6 alpha | Inspect door swings, window frames and flat roofs in plan, 3D and takeoff |
| 0.4.7 alpha | Reuse rectangular rooms with dimension overrides, local openings and typed instance IDs |
| 0.5.0 alpha | Edit local projects in Studio with linked source, 3D geometry, plans, component placement and undo |
| 0.5.1 alpha | Move and resize rectangular rooms through validated source edits in Properties, plan and 3D |
| 0.6 alpha | Review room and opening changes in plan and 3D, compare quantities and approve revisions from SDK or MCP clients |
| 0.7 alpha | Export IFC4 through Studio, CLI and SDK with stable IDs, optional IDS checks and a BCF viewpoint |
| 0.8 alpha | Overlay structure and services, detect intersections, review vertical shifts and assign a BCF issue to the service discipline |
| 0.9 alpha | Check Portuguese residential circulation and door dimensions with declared evidence, preview corrections and export reports |
| 0.9.1 alpha | Screen entrance and kitchen turns, counter gaps, flights and landings with documented scope |
| 0.9.2 alpha | Compare parcel setbacks, floor area, coverage, impermeability and height in plan and 3D using project limits |
| 0.9.3 alpha | Screen a declared single-family study against seven Santa Maria da Feira urban zoning categories |
| 0.9.4 alpha | Georeference local geometry, exchange GeoJSON, compare a public DGT parcel and inspect two Feira sheets |
| 0.9.5 alpha | Reconcile simulated surveys with a public parcel, screen zoning and compare restrictions |
| 0.9.6 alpha | Import DXF and DGT CRUS, screen plan editions and record local professional decisions |
| 0.9.7 alpha | Compare public parcel calculations with a separate GIS implementation and export discrepancies |
| 0.9.8 alpha | Recheck original evidence, bind local decisions to an assessment and test the packaged release |
| 0.9.9 alpha | Check edition 1, pin unreviewed sources, validate proposals and replay 17 compatibility fixtures |
| 1.0.0-rc.1 | Freeze edition 1 contracts, exercise large synthetic models, replay AI edits and prepare checksummed artifacts |
| 1.0.0-rc.2 | Compare 100 residential spaces with an external Archicad IFC schedule and verify exported room meshes |
| 1.0.0-rc.3 | Separate spaces and solids, trim L and T joins, validate two measured wall cuts and a slab opening |
| 1.0.0-rc.4 | Reconcile explicit envelopes, slabs, hosted fills and layered wall quantities with IFC meshes and screen the public source schedule |
| 1.0.0-rc.5 | Opening families, wrapped corners, residential IFC context and saved FreeCAD geometry checks |
| 1.0.0-rc.6 | Selective authoring for the pinned residential IFC, source identities and per-host volume comparisons |
| 1.0.0-rc.7 | Local IFC references, explicit storey mapping and revision reports with authored conflicts |
| 1.0.0-rc.8 | Rigid placement, batch conversion, provisional floor clearance and per-host revision choices |
| 1.0.0-rc.9 | Whole-storey wall proposals, vertical junction checks, 3D review and six independent IFC4 reimports |
| 1.0.0-rc.9.1 | Sibling .arq imports, responsibilities, 3D dimensions, north and solar studies, axial compression display |
| 1.0.0-rc.9.2 | Point-to-point 3D dimensions, snap previews, saved annotations and tolerance checks |
| 1.0.0-rc.9.3 | Typed imports, component placement, ownership, revision comparison and impact reports |
| 1.0.0-rc.10 | Paired IFC wall comparison, alignment screening, discipline reports and cross-file proposal previews |
| 1.0.0-rc.11 | Whole-building wall reconciliation, vertical comparisons, local issue register, BCF topics and discipline visibility |
| 1.0.0-rc.12 | Larger source files, interleaved IFC references, saved layer presets, section planes and BCF views |
| 1.0.0-rc.13 | Polygonal and faceted profiles, cuts, slopes, dimensioned SVG sections and selective IFC prism recovery |
| 1.0.0-rc.14 | Layered wall runs, mitred corners, gable trimming, curved openings and cross-storey intersection review |
| 1.0.0-rc.15 | Editable T junctions, hosted doors and windows, lintel deductions, hipped roofs and crossing gables |
| 1.0.0-rc.16 | Viewport authoring, door swings, oblique branches, compound roof trimming, overhangs and drainage quantities |
| 1.0.0-rc.17 | Wall endpoint and opening handles, swing screening, rainwater matching and independent IFC junction measurements |
| 1.0.0-rc.18 | Plan and 3D controls, live dimensions, snapping, swept door checks and opt-in IFC junction fitting |
| 1.0.0-rc.18.1 | Core publishing kit, local viewer preview, Node, React and Vite consumers, verified prerelease workflow |
| 1.0.0-rc.18.2 | Developer experience and npm distribution, tested TypeScript quick start, OIDC publication checks and separate viewer candidate |
| 1.0.0-rc.18.3 | npm publishing reliability, explicit staging, separate post-approval checks, README diagnostics and viewer preparation |
| 1.0.0-rc.18.4 | Public browser viewer RC, exact core peer, separate viewer staging and post-approval verification |
| 1.0.0-rc.18.5 | Documentation website, interactive WebAssembly playground, discipline examples and AI reference |
| 1.0.0-rc.18.6 | VS Code extension, formatter, Node, React and Vite starters, shareable playground drafts |
| 1.0.0-rc.18.7 | SketchUp Desktop extension with offline .arq import, tagged native geometry and metadata inspection |
| 1.0.0-rc.18.8 | Shared TypeScript bridge, SketchUp classification, validated .arq export and source recovery |
| 1.0.0-rc.18.8.1 | Extensions catalogue, versioned installer manifest, verified downloads and automatic GitHub release assets |
| 1.0.0-rc.18.9 | Archicad 30 Windows source preview, native wall exchange, Snapshot v1 JSON Schema and feet conversion. Desktop acceptance pending. |
| 1.0.0-rc.18.10 | Revit 2027 developer preview, level exchange, family matching and revision comparison. Desktop acceptance pending. |
| 1.0.0-rc.18.11 | Blender ZIP, two-storey geometry projection, Bridge exchange and headless mesh tests |
| 1.0.0-rc.18.12 | Codex plugin with nine workflows and local validation of single-file proposals |
| 1.0.0-rc.18.13 | Seven MCP tools, sibling projects, a unified download catalogue and project comparisons |
| 1.0.0-rc.18.14 | Bridge scope and identity checks, aligned snapshots, explicit removals, CLI and offline distribution |
| 1.0.0-rc.18.15 | Six project starters, Bridge staging workflow and an experimental Archicad MCP sidecar |
| 1.0.0-rc.18.16 | Selection revisions, overlap screening, native wall snapshots and manual height review (simulator and source preview) |
| 1.0.0-rc.18.17 | Studio workspace layouts, quick actions and opt-in verified cPanel deployment |
| 1.0.0-rc.18.18 | CAD module, schematic floor plans and layer-filtered text DXF exchange in Studio |
| 1.0.0-rc.18.19 | ZWCAD 2024 Standard LISP preview, selection exchange and reviewed Bridge conversion. Windows acceptance pending |
| 1.0.0-rc.18.20 | ZWCAD selection MCP, live file channel, manual and optional event refresh, revision review and compiled previews. Desktop test pending |
| 1.0.0-rc.18.21 | Review orthogonal DXF and ZWCAD candidates, compile selected geometry and preview a new draft in Studio. Real drawing validation pending |
| 1.0.0-rc.18.22 | Architectural plans, orthogonal sections, elevations and scaled sheets. Print and desktop checks pending |
| 1.0.0-rc.18.23 | Bridge revision decisions, incremental ZWCAD rectangle changes and Studio review. Native Undo and Windows acceptance pending |
| 1.0.0-rc.18.24 | Archicad 30 x64 development workflow, APX version check and MCP wall pilot. Confirm the new binary and desktop behavior on Windows |
| 1.0.0-rc.18.25 | Native walls and assemblies, explicit material mapping and GUID receipts. Windows build passed. Orientation and Undo checks pending |
| 1.0.0-rc.18.26 | Native doors and windows from captured defaults and wall GUIDs. Windows build passed. Desktop acceptance pending |
| 1.0.0-rc.18.27 | Slabs with holes, independent roof planes and manual zones. Windows build passed. Desktop acceptance pending |
| 1.0.0-rc.18.28 | Parametric GDL screen, embedded library installer, surface mapping and GUID receipt. Windows build passed. Script and desktop validation pending |
| 1.0.0-rc.18.29 | Bidirectional review of a selected door or window via MCP, conflict resolution, in-place proposal and verified checkpoint. Windows and desktop checks pending |
| 1.0.0-rc.18.30 | Local Leg-Up revision, approved PLN copy and read-only Archicad project checks. Private template and Windows validation pending |
| 1.0.0-rc.18.31 | Configurable local export adapter and three desktop observations for GUIDs and attribute presence. Real office trial pending |
| 1.0.0-rc.18.32 | Directed wall and composite checks, Codex PNG previews. Private office and desktop trials pending |
| 1.0.0-rc.18.33 | Single-floor Cycles rendering, named cameras, depth, context and local PNG comparison |
| 1.0.0-rc.18.34 | Building elevations, stairs, closed fills, procedural finishes, lights, Studio cameras and UHD settings |
| 1.0.0-rc.18.35 | Interior profiles, furniture placement, portable GLB catalogue, local material maps and environment lighting |
| 1.0.0-rc.18.36 | Swatch calibration, catalogue estimates, 3D furniture proxies and optional depth-guided local denoising |
| 1.0.0-rc.18.37 | Generative image guides, protected blends, drift maps and a printable catalogue estimate |
| 1.0.0-rc.18.38 | Exterior Cycles profile, wall assembly presets, Studio sections and matched facade comparison |
| 1.0.0-rc.18.39 | Wall profiles, slab and roof cuts, opening details, rendered sills and AI exterior comparison |
| 1.0.0-rc.18.40 | [Physical exterior wall studies](docs/physical.md), staged Cycles views, Studio and JSON export |
| 1.0.0-rc.18.41 | [Structural contacts](docs/supports.md) for walls, slabs, flat roofs, columns, beams and annotated footings |
| 1.0.0-rc.18.42 | [Bearing areas](docs/bearings.md), centroid offsets, layer overlap, exploded views and SVG sections |
| 1.0.0-rc.18.43 | [Geometric insulation checks](docs/thermal.md), junction plans, opening edges and pending review proposals |
| 1.0.0-rc.18.44 | [Insulation returns](docs/returns.md), validated source edits, physical pieces and quantities |
| 1.0.0-rc.18.45 | [Construction detail exchange](docs/detail-exchange.md), IFC4 insulation, SVG and DXF reconciliation |
| 1.0.0-rc.18.46 | [Assembly sections](docs/sections.md), A3 print sheets, local CAD profiles and system comparisons |
| 1.0.0-rc.18.47 | [Construction configuration](docs/construction-studio.md), project wall editing and eight viewport modes |
| 1.0.0-rc.18.48 | [Building envelope and waterproofing](docs/waterproofing.md), authored strips, developed quantities, Studio and IFC checks |
| 1.0.0-rc.18.49 | [Roof slopes and drainage](docs/drainage.md), graded membranes, gutter low points, outlets and section cuts |
| 1.0.0-rc.18.50 | [Multi-plane roofs and catchments](docs/catchments.md), outlet areas, local sinks, Studio maps and exchange |
| 1.0.0-rc.18.51 | [Stormwater networks and overflows](docs/stormwater.md), discharge routes, blockages and geometric checks |
| 1.0.0-rc.18.52 | [Rainfall scenarios](docs/rainfall.md), regional IDF, surface coefficients and pipe screening |
| 1.0.0-rc.18.53 | [Framed construction and masonry infill](docs/masonry.md), Studio, MCP, sections and IFC |
| 1.0.0-rc.18.54 | [Frame junctions and openings](docs/frame-junctions.md), face checks, lintels, sill beds and per-leaf review |
| 1.0.0-rc.18.55 | [Façade openings and frame placement](docs/placement.md), setback references, seals, subframes and folded flashings |
| 1.0.0-rc.18.56 | [Shutter boxes and sill drainage](docs/sill-drainage.md), partial recesses, curtain travel, sloped stone and folded end dams |
| 1.0.0-rc.18.57 | [Insulated shutter boxes and façade continuity](docs/insulated-box.md), EPS/XPS alignment, guide and panel clearance, local membrane lap |
| 1.0.0-rc.18.58 | [Skylights and roof openings](docs/skylights.md), flat slabs, inclined catchment faces, glazed curbs, shafts, flashing and net volumes |
| 1.0.0-rc.18.59 | [Stormwater chambers and gullies](docs/gullies.md), inspection chambers, grated inlets, sump storage, port levels and surface loads |
| 1.0.0-rc.18.60 | [Site walls and fences](docs/site-walls.md), terrain profiles, gates, quantities, stormwater conflicts, Studio, DXF and IFC |
| 1.0.0-rc.18.61 | [Archicad round-trip reliability](extensions/archicad/README.md#rc1861-round-trip-pilot), document-bound opening proposals, linked checkpoints, readbacks and 20 simulated cycles. Real PLN validation pending |
| 1.0.0-rc.18.62 | [Decision impact and LegUp](docs/decision-impact.md), partial selection, drawing dependencies, draft tasks and read-only verification against existing LegUp versions |
| 1.0.0-rc.18.63 | [Briefing and alternatives](docs/briefing.md), pinned LegUp versions, measured requirements, 3D comparison and local presentation and approval records |
| 1.0.0-rc.18.64 | [Architectural quality](docs/quality.md) with door routes, room zoning, threshold visibility, furniture and exterior window indicators |
| 1.0.0-rc.18.65 | [Native physical elements](docs/native-elements.md), typed catchments, skylights, site boundaries, walls, fences and gates, migration and [directive audit](docs/directives.md) |
| 1.0.0-rc.18.66 | [Native service routing and rainwater downpipes](docs/routing.md), shaft and wall checks, native rain networks, roof drainage, Studio and IFC |
| 1.0.0-rc.18.67 | [WC extraction and VMC](docs/ventilation.md), directed ducts, room balances, Studio, MCP, quantities and IFC4 |
| 1.0.0-rc.18.68 | [Ventilated crawl spaces](docs/crawlspace.md), Studio Explorer selection, downloadable models and searchable documentation |
| 1.0.0-rc.18.69 | [Foundation and service openings](docs/foundations.md), linked zones, Studio editing, IFC voids and net volumes |
| 1.0.0-rc.18.70 | [Foundation waterproofing and perimeter drainage](docs/perimeter.md), membrane joints, chamber ports and downstream route review |
| 1.0.0-rc.18.71 | [Terrain and buried services](docs/terrain.md), profiles, cut and fill, foundation depths, vent levels and conflicts |
| 1.0.0-rc.18.72 | [Survey import and terrain reconciliation](docs/topography.md), XYZ, CSV, alignment, coverage, dated comparison and reviewed edits |
| 1.0.0-rc.18.73 | [DXF terrain contours and breaklines](docs/topography.md), layer selection, constrained TIN, control residuals and grid contours in Studio |
| 1.0.0-rc.18.74 | [Native TIN terrain](docs/terrain.md), constrained survey surfaces, shared or grid proposals, triangle-based volumes, 3D and IFC4 linework |
| 1.0.0-rc.18.75 | [Terrain grading and building pads](docs/terrain.md), slope and wall modelling, cut and fill previews and searchable construction views |
| 1.0.0-rc.18.76 | [Advanced terrain grading](docs/terrain.md), inclined polygon pads, plan editing, vertex elevations and side slope controls |
| 1.0.0-rc.18.77 | [Multi-slope terrain grading](docs/terrain.md), independent vertex elevations, triangulated pads and side slopes on concave outlines |
| 1.0.0-rc.18.78 | [Advanced retaining walls](docs/terrain.md), re-entrant edges, variable height profiles and editable wall ends in Studio |
| 1.0.0-rc.18.81 | [Portuguese architecture licensing](docs/licenciamento-pt.md), editable draft documents and portable npm README links |
| 1.0.0-rc.18.82 | [Municipal planning rules](docs/pdm.md) for four Portuguese municipalities, project links and structural change review |
| 1.0.0-rc.18.83 | [Structural engineering coordination](docs/coordination-ifc.md) with IFC references, analysis links, interference checks and draft review requests |
| 1.0.0-rc.18.84 | [Structural change impact](docs/impacto-estrutural.md) with one baseline, retained contact areas, IFC conflicts and alternative opening positions |
| 1.0.0-rc.18.85 | [AI architectural design assistant](docs/assistente-arquitetura.md) for comparing Codex alternatives against the brief, terrain, PDM, budget and existing structure |
| 1.0.0-rc.18.86 | [AI design refinement](docs/assistente-arquitetura.md#refinar-uma-alternativa) in Studio with natural-language requests, branching history and measured changes to the brief, budget, PDM and existing supports |
| 1.0.0-rc.18.87 | [Tile layouts at any angle](docs/studio.md#adjusting-a-tile-layout) with wall alignment, 3D previews and automatic cut lists and quantities |
| 1.0.0-rc.18.80 | [Footing and trench excavation](docs/terrain.md), overlapping volumes, backfill, 3D and [Portuguese licensing dates](docs/licenciamento-pt.md) |
| 1.0.0-rc.18.79 | [Retaining wall foundations and drainage](docs/terrain.md), strip footings, waterproofing, drains, takeoff and IFC4 |

## Proposed milestones

See the [Areabranca decision workflow](docs/architectural-intelligence.md) for pilot criteria and dependencies.

| Version | Outcome                 | Demonstration required                                                                                                                                  |
| ------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pilot | DXF field validation | Review a surveyor’s ZWCAD export and independent checkpoints with the design team |
| Later | Native construction details | Migrate masonry, frame placement, membranes, returns and insulation roles with quantity reconciliation |
| Later | Typed modules and project metadata | Separate module parameters, model context, calculations and revision-bound evidence as described in the directive audit |
| Later | Rehabilitation | Record survey confidence, intervention states, phased drawings and quantities |
| Later | Portuguese submissions | Version municipal sources, calculations, drawing sets and descriptive reports for professional review |
| Later | Specialist coordination | Reconcile IFC and services, assign issues and verify resolution in LegUp |
| Later | Office field validation | Compare furniture, calibrated finishes and lighting with office reference views |
| Pre-stable | Independent pilot | Replay external projects, measure browser performance and compare survey, official constraints and professional findings |
| 1.0     | Stable public contracts | Publish compatibility guarantees for syntax, IDs, IR and SDK. Run migration fixtures and reproduce a reviewed project from a clean checkout             |

## How to evaluate progress

Use [Courtyard](examples/courtyard.arq) for small regression cases and [Quinta](examples/materials.arq) for cross-storey coordination. Before 1.0, pilot an anonymized real project with an architect and an engineer. Record discrepancies between the source, drawings, quantities and exchanged model. Turn each confirmed discrepancy into a reproducible test.

Preserve the Rust compiler as the authority for language semantics. Keep the core usable without a browser, cloud account or AI provider. Document breaking changes and migrations in [RFCs](rfcs/). Treat regulatory checks and engineering proposals as inputs to professional review.
