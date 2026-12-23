# RFC 0003 · Materials, construction layers and quantity records

Implemented in 0.4.1-alpha.1 as additive IR 4 fields. Native and WASM share the compiler. See [the full house](../examples/materials.arq).

## Example

```arq
material Plaster { color "#F5EFE1" price 5 EUR/m2 }
material Core { density 1000 kg/m3 price 200 EUR/m3 }
assembly Sandwich {
  layers { Plaster 10 mm Core 18 cm Plaster 10 mm }
}
building Studio {
  floor Ground {
    height 3 m
    wall Facade { from (0 m,0 m) to (4 m,0 m) assembly Sandwich }
    door Entry { host Facade offset 1 m width 1 m height 2 m }
  }
}
```

This wall is 200 mm thick. Its net area is 12 − 2 = 10 m² per layer. The core contributes 1.8 m³, 1,800 kg and €360. Each plaster layer contributes €50. The priced subtotal is €460. The plaster mass is unknown.

## Declarations

After any let declarations, declare materials followed by assemblies before the building or before its first floor. Reuse a library file by concatenating its text, a newline and the building source before compilation. No network resolver is involved. Both blocks share names. Avoid duplicate declarations.

- Material properties are optional and order-independent. Use color #RRGGBB, texture plain/wood/stone/tile, roughness and metalness from zero to one, positive density in kg/m3, and one nonnegative price in EUR/m2 or EUR/m3. Superscript units also work. The initial colour is #eeeeee with roughness 0.75 and metalness 0. Textures are generated locally with Three.js colour and bump maps.
- List 1 to 32 ordered material/length pairs in layers. Repeated layers count separately. The sum defines wall thickness. Layer order goes from the left to the right of the directed wall, looking from its start toward its end. Check orientation for asymmetric assemblies. The viewer uses approximate end caps.
- Set floor defaults after thickness with exterior Envelope followed by interior Partition. These correspond to one and two adjacent rooms respectively. Independent walls require explicit assignment. A wall's assembly replaces its default. Writing thickness instead clears its assembly.
- Finish a room definition with optional finish Oak then ceiling Plaster. Terraces and pools accept finish only. These are area-only assignments. A volume price requires a layer thickness and is rejected on a surface.

## Quantities and scope

model.materials and model.assemblies are definition arrays. model.quantities has one row per assigned surface or wall layer, with floor, source ID, kind, material, area in m², volume in m³, mass in kg and cost in EUR. Unavailable quantities and absent rates yield null, distinct from zero. The CSV records rates and pricing units. Aggregate before rounding to cents.

Wall area uses centreline length times height less openings, once per segment. Wall volume uses layer depth. No corner, joint or reveal corrections. Room finishes follow polygon area less incoming stair voids. Ceilings subtract the opening to the next level. The ceiling view is an overlay. It does not construct ceiling geometry. Room dimensions include the wall centreline allowance.

The report covers the chosen levels, regardless of visibility. It excludes all unassigned materials, openings as products, structural slabs, equipment, labour, waste, tax and other project costs. This is a geometric estimate using user-entered rates. It provides no engineering certification or supplier quotations.
