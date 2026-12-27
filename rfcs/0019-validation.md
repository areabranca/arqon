# RFC 0019 · Independent field calculation checks

## Scope and evidence

Open **Field.arq → Site → Run independent GIS checks**. Studio compares its current calculations against [37 stored reference values](../examples/field.gis.json). It runs locally. Reproduce the reference separately with Python. Agreement measures consistency between implementations. The underlying example still fails its site tolerances. The signed difference is Arqon minus reference.

The cadastral polygon is public DGT feature AAA001836887. See [the projection and CC BY 4.0 credit](0016-geography.md) and [DGT CRUS feature 113021 and licence](0018-field.md). A [fresh DGT check](../validation/dgt-snapshot.json) on 25 December 2026 matched the archived cadastral and CRUS geometries and found the parcel inside municipality 0109. The source area field is 1720 m². Its projected geometry measures 1720.419312 m². The CRUS source edition remains 2015-06-05. The [2026 publication](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971) and [municipal sheets](https://cm-feira.pt/web/guest/pdm) need separate review. No current classification was inferred.

The building, survey, controls, strip and reviewer are simulated. No independent architect or field surveyor has verified this case. Keep the returned decision.

| Independent result | Value |
| --- | ---: |
| Survey area | 1705.710157 m² |
| Common area | 1687.048020 m² |
| Cadastre only | 33.371293 m² |
| Survey only | 18.662138 m² |
| Symmetric difference | 52.033430 m² |
| Largest sampled boundary offset | 2.813937 m |
| P3 east error | 0.400 m |
| Control RMS | 0.233095 m |
| Envelope after 3 m setbacks | 1117.223955 m² |
| Footprint / two-storey gross area | 120 / 240 m² |

## Independent reference generation

The [Python script](../validation/check_field.py) reads the original DXF and GeoJSON files. It imports no Arqon module or result. The source basis is a pinned identifier. An intentional change to the case requires fresh review of assumptions before replacing the reference. The optional Python environment is separate from the npm build.

```sh
python -m venv .venv
.venv/bin/python -m pip install -r validation/requirements.txt
.venv/bin/python validation/check_field.py > /tmp/field-check.json
node dist/sdk/validation-cli.js examples/field.arq /tmp/field-check.json
```

PROJ projects longitude and latitude to EPSG:3763. ezdxf reads the closed LIMITE polyline. GEOS computes intersection, symmetric difference, discrete boundary Hausdorff distance and the negative buffer. Control predictions use origin (−35117, 137650) m and zero rotation. Building quantities use a separate hand calculation from the example dimensions, two 10 × 12 m floors, 0.2 m between clear heights and a 0.3 m roof. Withholding the zone is a reference expectation for the outdated layer, not a legal determination.

Optional `--live` sends the public example bounding box to three DGT endpoints. It prints a new snapshot without updating fixtures. Compare IDs, containment, source edition and geometry equality. Retrieval timestamps and byte hashes can differ. Use `--responses DIRECTORY` to check saved cadastro.json, municipios.json and crus.json offline.

## Compare external findings

On a georeferenced survey project, select **External assessment → Export blank template**. Provide authorized source drawings and observation files separately. The JSON template contains the field review basis and keys, with blank measurements. A reviewer supplies kind (professional or gis), reference, method, ISO day and expected values. Use JSON numbers in metres and square metres, percentage points for coverage, a ratio for FAR, booleans for thresholds and a zone code or withheld for zoneCandidate. Keep unavailable values null. The restriction index starts at one in parcel order. Report control offsets as observed minus predicted.

Import the completed JSON under **External assessment**. Export the comparison, Portuguese report or disputed polygons. The last file uses longitude and latitude and contains precise geometry and source references. Preserve DGT attribution when sharing derivatives. Assessment results stay separate from the source and never alter review decisions. The assessment digest hashes reserialized JSON in input key order. It does not authenticate a reviewer.

Area tolerance is 0.01 m², length tolerance 0.001 m, coverage tolerance 0.001 percentage points and FAR tolerance 0.00001. Storeys and categorical checks require equality. Numeric comparisons include 1e-10 rounding slack. These are software comparison thresholds. The example's 0.10 m and 2 m² field tolerances remain independent. Missing values prevent agreement. Project changes invalidate the basis. Review-only notes do not.

## Regression workflow

```sh
node dist/sdk/validation-cli.js examples/field.arq --template
node dist/sdk/validation-cli.js examples/field.arq examples/field.gis.json --html > comparison.html
```

The packaged command is arqon-validate-field. Exit codes are 0 for agreement, 1 for invalid or stale input, 2 for discrepancies and 3 for missing values only. Keep discrepancies as local fixtures until authorized for sharing. [Tests](../tests/validation.test.ts) exercise positive and negative controls. The SDK module @areabranca/arqon/validation exports blankAssessment, compareAssessment, comparisonHTML and discrepancyGeoJSON. Pass the planningReport and its own fieldReview together.
