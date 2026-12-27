# RC.4 · Building envelope and quantity reconciliation

Open **Envelope.arq** in Studio. In the Site tab the dashed green outline shows each declared floor perimeter. Open **Explorer → Ground / Slabs → @slab2** to inspect the thinner slab with a square void. Use **Quantities → Save report** to download the project schedule, then **Export IFC** for the geometry check. In Portuguese use **Explorador → Lajes**, **Quantidades → Guardar relatório** and **IFC**.

## Language and geometry

On an explicit floor, repeat the slab clause before rooms and walls. Voids belong to the immediately preceding slab. Declare one optional envelope after the last void.

```arq
building Example {
  floor Ground {
    height 3 m construction explicit
    slab 220 mm boundary [(0 m,0 m),(4 m,0 m),(4 m,5 m),(0 m,5 m)]
    slab 180 mm boundary [(4 m,0 m),(8 m,0 m),(8 m,5 m),(4 m,5 m)]
    void boundary [(6 m,3 m),(7 m,3 m),(7 m,4 m),(6 m,4 m)]
    envelope boundary [(0 m,0 m),(8 m,0 m),(8 m,5 m),(0 m,5 m)]
  }
}
```

- The first plate retains the RC.3 fields and ID. Extra plates use `extraSlabs` with declaration-order IDs `@slab2`, `@slab3` and so on. Reordering them can change references. Each top is at floor elevation. Automatic spacing uses the deepest plate. A stair well must fit one plate when slabs exist.
- Outer rings may touch. Overlapping outlines, even inside another plate's void, fail with B010. Voids must be strictly contained and disjoint.
- Equal-thickness oblique L joins use the angle bisector, up to a longitudinal shift of ten times the half-thickness. Each wall layer ends at the same cut plane. Its quantity uses the layer centre offset. Orient adjoining walls consistently for matching layers. Existing square corners retain their through-wall rules. Oblique T joins, crossings, incompatible widths and openings intersecting an end cut require redesign.
- Explicit openings with a declared frame export jambs and a head plus a closed door leaf or two panes, a mullion and a sill. Frame depth is 85% of host thickness. Pane depth is 23% of that depth. Leaf depth is capped at 40 mm. Studio shows door swing separately. Undeclared frames retain proxy IFC fills. Manufacturer profiles, hardware and automatic continuity across different assemblies remain open work.

## Measurement basis

```ts
import { compile } from '@areabranca/arqon'
import { reconcileEnvelope } from '@areabranca/arqon/envelope'
import { planning } from '@areabranca/arqon/planning'

const result = compile(source)
if (result.success) {
  const report = reconcileEnvelope(result.model)
  if (report.balanced) console.log(planning(source, result.model).footprintM2)
  else console.log(report.issues)
}
```

The example assumes an explicit model with a parcel declaration. Quantities also work without a parcel. For explicit planning, every floor must declare an envelope containing each indoor room, wall profile and slab outline. Mixed legacy and explicit models, missing envelopes and protrusions above 0.000001 m² per shape withhold site calculations. The author determines what counts towards the planning outline. Review overhangs, roof projections, external works, exclusions and basements separately. Containment cannot prove the perimeter is correct.

The footprint unions all outlines at or above datum. Gross area sums them, counting voids. The municipal all-storeys calculation also includes declared basement outlines. These are simulation inputs. Actual local interpretation and professional review remain pending.

The report compares room polygons, slab gross less voids, wall net faces against solid strips, and individual material layers against the assembly. It flags absolute differences over 0.000001 in the corresponding units. Estimates use only priced wall layers. Missing rates and unlayered walls have separate counts. A balanced schedule can still be incomplete.

| Two-storey illustrative fixture | Result |
| --- | ---: |
| Projected footprint | 43.3125 m² |
| Gross area | 86.625 m² |
| Indoor room boundaries | 72.485 m² |
| Slab area after two 1 m² voids | 84.625 m² |
| Slab volume | 17.398125 m³ |
| Wall volume after eight openings | 37.4164 m³ |

## Reproduce the independent checks

Use the repository setup and `npm run release:bundle`. Install `exchange/requirements.txt` in a Python environment. Save the two Studio downloads as Envelope.ifc and quantities.json. Get the pinned Schependomlaan design IFC following [the residential study](0024-residential.md).

```sh
python exchange/envelope.py Envelope.ifc quantities.json
python exchange/source_quantities.py schep.ifc > source-quantities.json
```

The first command specifically checks the authored two-storey fixture against its schedule and hand calculations. It reopens IFC solids with IfcOpenShell, checks EXPRESS and IDS, compares placement and volumes, and unions the slab exterior projections with Shapely. The sample's slab outlines coincide with its declared envelopes. This assumption need not hold elsewhere.

The second check uses the original public IFC directly. It compares BaseQuantities.NetVolume with closed wall and slab meshes. Door Area and window GrossArea are screened against OverallWidth × OverallHeight. The threshold is the larger of 0.0001 in SI units and 0.1% of the scheduled value. The pinned source uses millimetres for lengths, square metres for areas and cubic metres for volumes.

| IFC type | Matched | Review | Missing schedule field | Unavailable geometry |
| --- | ---: | ---: | ---: | ---: |
| Wall | 876 | 0 | 2 | 56 |
| Slab | 275 | 0 | 4 | 0 |
| Door | 27 | 77 | 101 | 0 |
| Window | 60 | 7 | 192 | 0 |

Open or non-manifold meshes are excluded from volume comparison. Opening conventions may explain differences. Investigate by GlobalId before relying on quantities. The public file is a source consistency study. Arqon's reconstruction covers the [100 spaces](0024-residential.md) and [selected physical samples](0025-construction.md). A complete Archicad round trip and an independent professional schedule remain outstanding.
