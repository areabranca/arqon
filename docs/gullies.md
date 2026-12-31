# Stormwater chambers and gullies

Open [Gullies.arq](../examples/gullies.arq) in Studio. In Construction → Stormwater network select J, Yard or Silt. Inspect the two perpendicular sections, edit levels and apply the scenario. The two sheets per direction for deep chambers show the top and the base. Switch to Rainfall for coefficient-weighted demand. MCP read_project with thermal enabled includes stormwater and rainfall.

## Authoring

The optional boxes array in @stormwater details existing nodes. Ordinary chamber nodes can keep their previous symbolic envelope. Each gully and trap requires one detail. In the example the Yard node is a gully at (6000, −3000, −380). Its detail is as follows.

```json
{"node":"Yard","size":500,"wall":50,"rim":-20,"bottom":-600,"inverts":{},"basin":"Patio","areaM2":24,"coefficient":0.75}
```

- Coordinates and levels are local to the network floor in mm. Size is the outside square width. Wall also sets the base thickness. Rim is the top of the 30 mm cover or nine-bar grate. Bottom is the underside of the base.
- The node Z is the outgoing pipe axis. Subtract half the nominal diameter to get the modelled outlet invert. Inverts maps each upstream node to the nominal lower edge of its pipe at the chamber. The hydraulic bore remains separate. These levels use nominal coordination envelopes.
- Use one horizontal plan direction per side and a bend before a diagonal or vertical approach. Pipes run between exterior faces. Ports use 16-sided circular cuts. A raised outlet, blocked node, backfall or interference marks the route for review. Obstacle screening uses bounding envelopes for detailed boxes, unrelated pipes in the same network and floor columns and beams.
- A gully introduces one independently declared surface basin. Use a unique basin name, an area in square metres and a coefficient from zero to one. The author must exclude area already represented by roof faces or another basin. The network requires a catchment. Surface boundaries are not inferred from terrain.

## Replay

The roof contributes 48 m². Patio adds 24 m² gross and 18 m² effective. J receives the roof runoff and Silt receives both branches. Block Yard to isolate the patio, or block Silt to test the emergency route from R6. The example uses synthetic levels and rainfall assumptions. Silt has a 640 mm clear width and a 240 mm sump below the outlet, giving 98.304 L of geometric storage.

This study excludes inlet interception capacity, sediment loading, surcharge, groundwater, cover loading and structural design. Confirm levels and component specifications independently.

After building the SDK and installing the exchange validator dependencies, use a fresh directory.

```sh
node tools/exchange.mjs examples/gullies.arq /tmp/yard-study
node tools/section-gallery.mjs /tmp/yard-study /tmp/yard-study/sections.html
python tools/validate-exchange.py /tmp/yard-study
```

W001.dxf carries pipe axes, rim and base outlines and grate centre lines. Compare W001-boxes.csv, W001.csv and H001.csv for levels, gross collection and effective load respectively. IFC4 uses IfcDistributionChamberElement for inspection chambers and sumps, and IfcWasteTerminal for grated gullies. Bill rows retain the existing chamber and floor drain categories with type and size in the detail.
