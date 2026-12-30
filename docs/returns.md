# Insulation returns

Open Returns.arq in Studio. In Studies → Exterior walls → Thermal continuity, select Ground and Front/Entry/head. Enter 15 mm, validate, inspect dimensions and the net change, then approve. The editor adds one annotation. Undo restores the previous source. Select a modelled detail to preview removing it. Re-run the study after editing. Front/Entry/threshold at 10 mm is blocked by the raised stone sill.

An offline thermal HTML includes the complete source. Only share it if that source may be disclosed. Approval downloads a new .arq copy. Recompile that copy before continuing. Keep the original revision, exported review and edited file together in version control for traceability. The review JSON is a proposal, never a signature.

## Authoring

Copy an exact finding ID from the thermal report. Use a separate line in the entry file for each return, at most 256. Examples from the fixture follow.

```arq
// @insulation Cork
// @return {"target":"Ground/L/0,0"}
// @return {"target":"Ground/Front/Garden/head","mm":20}
// @return {"target":"Upper/Studio.south:1/base/slab"}
```

- L corners require compatible, equal insulation bands and a rectangular proposal. Height follows their shared vertical extent. Recheck coordinate IDs after moving a corner.
- Jambs, heads, sills and thresholds require a positive thickness within the frame width. Depth ends at the outer face of the centred frame. Horizontal pieces take precedence over jambs.
- Intermediate slab edges inherit the wall strip width and extend down by the reported slab thickness. Verify support, local slab setbacks and exposed surfaces manually.
- R044 rejects malformed, duplicate, stale and unsupported targets or intersections with the checked solids. Check other geometry separately, including arbitrary forms, service routes, roof profiles and proprietary frame sections. No calculated thermal performance or compliance is implied.

## Reproduction

After building the SDK, use new output paths for each run.

```sh
node tools/physical.mjs examples/returns.arq study.thermal.json
node tools/physical.mjs examples/returns.arq study.thermal.html
```

MCP read_project with thermal enabled reports returns.pieces in metres and returns.quantities per floor and material. A modelled finding retains the original gap measurement. Use billOfQuantities on the compiled model for the additional wall layers. The bill rounds rows and uses m³ for volume prices, otherwise m². Use the thermal report for unrounded comparisons. The SDK and Studio interpret the comment annotations. Compile the source again after serialization. The raw Rust model and native connectors do not carry the added pieces. See [IFC and CAD exchange](detail-exchange.md) for exports from compiled source.

## Independent dimensional check

With dimensions in metres, two corners contribute 2 × (0.135 + 0.055) × 3 × 0.08 = 0.0912 m³. Garden and East contribute (2 × 1.48 + 2.5 + 2) × 0.0925 × 0.02 = 0.013801 m³. The upper slab adds 10 × 0.25 × 0.08 = 0.2 m³. Total added cork is 0.305001 m³ across nine solids. These are geometric amounts before waste. Comparison with an independently drafted office detail is pending.
