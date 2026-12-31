# Rainfall scenarios and hydraulic screening

Open Rainfall.arq in Studio and choose Construction → Rainfall and capacity. The example uses a synthetic restriction on J → Main. Enter 80 instead of 35 for the internal diameter, apply, then clear the field and apply again. Undo restores the previous scenario. Red indicates demand exceeding capacity or an invalid path, teal indicates demand within the simplified estimate, grey indicates inactivity and amber identifies missing data. Refer to the pipe selector for the specific reason.

## Inputs

Use one JSON comment per [stormwater network](stormwater.md) in the main source. The TypeScript wrapper reads this convention. Keep the .arq source when exchanging models. The Rust grammar and serialized edition 1 model do not retain the comments.

```arq
// @rainfall {"roof":"Twin","location":"Santa Maria da Feira (estudo)","region":"A","minutes":5,"years":10,"bore":{"R6":100,"R7":100,"West":110,"East":110,"J":35,"Spill":80,"Edge":80,"Foot":100},"manning":0.013,"kMm":0.25,"fill":0.25}
```

- The location is a label. Select the region explicitly. The example assumes A for numerical testing. It does not establish a municipal classification. Verify the site, applicable authority and local data.
- Regional mode uses I = a × t^b in mm/h with duration t in minutes. Compare 2, 5, 10, 20, 50 and 100 years. The tool limits duration to 5–120 minutes as a study range. B at 10 years uses the published value 232.21 without rescaling A.
- For local data set region to manual, provide numeric intensity in mm/h and name its source. State duration and return period. The source is author-supplied. Arqon does not verify its provenance. Separate @stormwater rain inputs describe the earlier potential-rain study and are never substituted here.
- Use coefficients keyed by zero-based triangular face number, for example `"coefficients":{"0":0.6}`. The default is 1. Multiply the projected parts of each face by C and aggregate along the active network path. A coefficient below 1, a duration other than 5 minutes or a return period below 5 years triggers an exploratory flag. See articles 128, 210 and 211 of the Portuguese regulation.
- The bore map assigns internal mm by upstream node. Values cannot exceed the modelled diameter. Missing internal diameter or roughness leaves capacity unknown. The tool never resizes the model automatically. The 35 mm restriction is deliberately illustrative.
- H052 marks invalid inputs. Use only author-confirmed roughness and filling values. The test parameters are illustrative.

## Methods and limits

Projected inflow Q in L/s equals I × Σ(C × A) / 3600 for plan areas A in m². A basin contributes once to the active primary or emergency path. Unserved demand stays separate. The screen does not reroute flow when a pipe exceeds capacity. Test blockage separately in Stormwater network.

For collectors the uniform full-pipe Manning estimate in SI is 1000 × A × (D/4)^(2/3) × √S / n, with flow area A in m², bore D in m and positive fall ratio S. For vertical pipes the Wyly–Eaton screen uses 0.00025 × kB^(-0.167) × di^2.667 × f^1.667 in L/s with roughness kB and internal diameter di in mm and filling factor f. The theoretical bore is rounded upwards after inversion. It does not determine the nominal product, regulatory minimum or permitted connection sizes.

Check inlet head, outlet restrictions, fittings, downstream water levels, ventilation, minimum diameters and local requirements separately. No hydraulic routing, backwater, emergency activation or regulatory approval is implied.

## Reproduce

```sh
node tools/exchange.mjs examples/rainfall.arq export52
python tools/check-rainfall.py export52
python tools/validate-exchange.py export52
```

Use a new folder. Open H001.html for the calculation and H001.csv for pipe results. The Python numerical check is specific to the three supplied Twin scenarios. MCP read_project with thermal set to true returns thermal.rainfall. Geometry is unchanged by scenario selection.

## References

- [Portuguese DR 23/95, particularly articles 128, 210–211 and 230–232](https://diariodarepublica.pt/dr/detalhe/decreto-regulamentar/23-1995-431873)
- [Regional coefficients reproduced in the annexes hosted by APA, p. 67](https://siaia.apambiente.pt/AIADOC/AIA2756/eia_sovenaxxi_anexos_v32019415102334.pdf#page=67)
- [US EPA SWMM 5.1 manual, conduit flow](https://www.epa.gov/sites/default/files/2019-02/documents/epaswmm5_1_manual_master_8-2-15.pdf#page=52)
- [HR Wallingford SR 620, equation 10.1](https://eprints.hrwallingford.com/id/eprint/495/1/Manual-roof-drainage-system-HRWallingford-SR620.pdf#page=44)
