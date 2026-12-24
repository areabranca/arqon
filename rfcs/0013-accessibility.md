# RFC 0013 · Turning space, kitchens and internal stairs

PT.DL163.dwelling 0.2.0 extends [the national pilot](0012-portugal.md) for a single new Portuguese dwelling. The source format remains compatible. Previously unclassified entrances, kitchens and modeled stairs now produce missing findings. Review each dwelling separately. A declaration covers only its target.

## Evidence and limits

Consulted on 24 December 2026, the [consolidated Annex to DL 163/2006](https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/2006-108253479-108255779) provides the dwelling criteria. See [the published drawing in 4.4.1](https://files.diariodarepublica.pt/1s/2006/08/15200/56705689.pdf#page=18) for the turning circle. Check the applicable version for each intervention.

Open **Accessibility.arq** in Studio. In **PT → Element evidence**, select the element and use. Provide a drawing reference and measurements in whole millimetres. Save the source. Each target has one use. For mixed-use spaces or irregular layouts, request professional review.

| Annex | Evidence | Dimension screened |
| --- | --- | --- |
| 3.3.1 and 4.4.1 | entrance, clearWidthMm and clearDepthMm | 1500 mm diameter at the dwelling entrance |
| 3.3.3 (1–2) and 4.4.1 | kitchen, same rectangle measured after fitting counters | 1500 mm diameter with conditional overlap |
| 3.3.3 (3) | gapMm | Narrowest counter-to-counter or counter-to-wall distance of at least 1200 mm |
| 3.3.5 (1) | stair, lossMm and landingWidthMm | Flight width minus deductions and minimum width across landings and intermediate platforms, each at least 1000 mm |
| 3.3.5 (2) | topMm and bottomMm | At least 1200 mm at each end, measured along travel |

Use one unobstructed, axis-aligned rectangle at the best documented turning position. Measure X and Y at the same location, excluding projections. The smaller span determines the available diameter. Studio checks the rectangle against modeled room extents. It cannot locate obstacles, verify door swings, reconstruct finishes or search for a better position. A failed rectangle calls for checking alternative layouts.

For a kitchen with overlap, supply axis (x or y), minimum plinthMm and the available recesses startMm and endMm along that axis. Declare only sides under a counter. Omitted sides claim no overlap. At 300 mm plinth height or above, count up to 100 mm per side. No allowance increases gapMm. Refer multidirectional or variable-height conditions for review.

Identify the stair on its arrival floor. Set habitable to true if it serves habitable rooms. Set alternative to true if a ramp or mechanical lifting device offers alternative access. Dimensional checks run only for true and false respectively. Unknown applicability requires evidence. An alternative or non-habitable use requires review. The stair run provides no landing depths.

## Reproduce the sample

Run `node dist/sdk/pt-cli.js examples/accessibility.arq` after building. The fictional study shows two deficits of 50 mm. The kitchen turn reaches 1500 mm with 150 mm of documented overlap. The counter gap and upper landing depth are each 1150 mm. The designer must check the actual details before recording revised measurements. These findings never propose automatic geometry edits. Changing evidence alone cannot correct construction.

Export the Portuguese sheet for review and retain the JSON and matching source for the underlying assumptions. Recheck all declarations after design changes. Reports always require professional review. Municipal planning, route continuity, ramps, bathrooms and other untested provisions remain outside this extension.
