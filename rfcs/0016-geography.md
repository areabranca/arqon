# RFC 0016 · Georeferenced parcel studies

## Reproduce the Feira study

Open **Cadastro.arq → Site**. The DGT cadastral geometry is public. The house, study limits and 9 m orange strip are fictional. No municipal classification is assigned. The example is a geometry regression and cannot establish ownership, buildability or the accuracy of a land survey.

The source is the [DGT Cadastro Predial dataset](https://dados.gov.pt/pt/datasets/cadastro-predial) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [OGC API query](https://ogcapi.dgterritorio.gov.pt/collections/cadastro/items?bbox=-8.57,40.90,-8.51,40.95&limit=100&f=json) returned feature AAA001836887 on 25 December 2026. The [fixture](../examples/feira-dgt.geojson) retains the original geometry, selects one feature and replaces its properties with source, attribution and area. The [.arq study](../examples/cadastro.arq) projects the eight vertices into PT-TM06, translates them to local metres and rounds local coordinates to six decimals. Retain the data credit when sharing derivatives.

| Measurement | Result |
| --- | ---: |
| Published area field | 1,720 m² |
| Projected area | 1,720.419312 m² |
| Difference | +0.419312 m² |
| Illustrative absolute tolerance | 0.5 m² |
| Intersection with the [synthetic strip](../examples/test-strip.geojson) | 182.516294 m² |
| Share of the parcel | 10.60883% |

The tolerance is a study input. Agreement in area does not check the position of individual corners. Independent calculations with pyproj 3.8 and Shapely 2.2 produced 1720.419312217 m² and 182.516293930 m². An on-site survey, legal boundary check and comparison with a designer's control points remain outstanding.

## Municipal sheets

Choose **Feira · sheet 153-2** in the parcel panel. The browser requests the selected image from CM Feira. The request uses a fixed public URL with no parcel coordinates. The offline outline uses no network. Use **Or load original 153-2 JPEG** for a downloaded original. Local files must match the calibrated SHA-256 digest. If the municipality changes the image, verify the frame before updating the calibration.

The [municipal PDM page](https://cm-feira.pt/web/guest/pdm) publishes these separate sheets. Open the originals to see the legend and full context.

- [Ordenamento I · land classification](https://cm-feira.pt/documents/20142/2998982/153-2.jpg/fff31c71-7ee7-a71a-9e74-3998a0a1a9a3?t=1791305796725)
- [Condicionantes I · general constraints](https://cm-feira.pt/documents/20142/3000105/153-2.jpg/ff91515c-6846-dd5b-1d7b-709da0314762)

For 9362 × 4961 px originals, the grid ranges from −40002 to −32002 m east and 134998 to 139998 m north. The printed frame starts at pixel (938, 570) on the first image and (480, 596) on the second. Its approximate span is 6298 × 3938 pixels. The display is north-up and linearly interpolated from the printed grid. At about 1.27 m per source pixel, enlargement can make boundaries appear more precise than they are. Display requires the entire parcel inside the sheet frame. Check the municipality, edition, map coverage, nearby limits and other applicable sheets manually.

Neither raster is bundled or analyzed for colour. Zoning remains a separate [PDM declaration](0015-feira.md). Intersection areas refer only to imported vectors. No official restriction is inferred from the orange example. The synthetic study gives no assurance that a building can be placed here.

## Import, edit and export

1. Open a project with an existing [study parcel](0014-planning.md). In Site choose **Georeference / import GeoJSON** or **Edit georeference and layers**.
2. Enter the source and date. Enter the easting and northing of local (0,0) in [ETRS89 / Portugal TM06](https://www.dgterritorio.gov.pt/atividades/geodesia/sistemas-referencia/portugal-continental/PT-TM06-ETRS89). Positive rotation turns local X counterclockwise from grid east. Confirm control points in survey software. The sample uses (−35117, 137650) m and 0°. Do not reuse those values at another location.
3. Optionally enter the reference area and tolerance together. To replace a boundary, select one GeoJSON polygon and explicitly set an initial setback for every edge. Check the study limits, surface assumptions and setbacks again. The building stays at its local coordinates.
4. To intersect restrictions, provide a source and local GeoJSON extract. Previous restrictions persist in projected coordinates unless cleared. Add each source separately. Overlaps are independent and may overlap one another. A boundary touch contributes zero area.
5. Preview and apply. Studio clears earlier municipal evidence when this workflow changes the frame or boundary. Undo restores the previous source. Manual source and SDK edits require the caller to recheck geographic evidence. Save the .arq file to retain all data.
6. **Export parcel GeoJSON** writes just the boundary in longitude/latitude, with a closed counterclockwise exterior. Reimport may reverse edge numbering. The planning JSON includes the source revision, PT coordinates, local and projected clipped polygons and evidence. The Portuguese sheet summarizes the measurements. Local drafts, exports and MCP read_project responses can contain precise coordinates.

## API and supported geometry

The optional geo field lives on @parcel. The [SDK](../sdk/geography.ts) is available at @areabranca/arqon/geography. Import uses [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946) longitude first. The regional bounds check is a coarse mainland envelope. The projection uses GRS80 with zero offsets and unit scale. It treats WGS84 and ETRS89 as aligned for this preliminary study. It does not convert observation epochs, orthometric heights, local survey datums or ground distances.

```ts
import { importParcel, importRestrictions, geographicReport } from '@areabranca/arqon/geography'
import { readParcel } from '@areabranca/arqon/planning'

const study = readParcel(source)
if (study?.geo) {
  const boundary = importParcel(parcelFeature, study.geo)
  const restrictions = importRestrictions(restrictionFeature, 'Study extract')
  const result = geographicReport({
    ...study, boundary, geo: { ...study.geo, restrictions }
  })
  console.log(result.deltaM2, result.intersections)
}
```

Supported input is a closed two-dimensional Polygon or single-part MultiPolygon, bare or wrapped in a Feature or FeatureCollection. The original v0.9.4 parcel required 3–64 strictly convex vertices. [RFC 0017](0017-survey.md) expands support to simple concave outlines. Use up to 12 simple restriction polygons, each with at most 512 vertices. Holes, multipart parcels, self-intersections, custom CRS tags and unclosed GeoJSON rings require preprocessing. Studio limits each input to 1 MB and the complete source to 256 KiB. No hull substitution or silent simplification occurs.

Run `node dist/sdk/planning-cli.js examples/cadastro.arq` after building. Compare with [the regression tests](../tests/geography.test.ts). For independent reproduction, load the fixture with Shapely, transform using pyproj.Transformer.from_crs(4326, 3763, always_xy=True) and measure polygon area and intersection in the projected system.
