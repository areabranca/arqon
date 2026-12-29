# Generative rendering and office pilot

Use a source checkout with Node 22.12+, Blender 4.3 Cycles, `npm run setup` and `npm run build:ts`. Set ARQON_BLENDER if needed. Studio exports settings under Studies. Enable local AI to request the aligned passes. The examples below use the included demo and write to fresh destinations.

~~~sh
node tools/render.mjs examples/lounge.arq salon.png --options examples/views/calibrated.json
node tools/generative.mjs prepare salon.png guides
~~~

Open guides/request.json. The folder contains the Cycles frame, near-white depth, red architecture / green furniture / black context segmentation and a white editable mask. Add a custom prompt by passing a text file after guides. The pack omits the catalogue, prices and source. Images, embedded metadata and custom prompts can still expose private information. Review all files and secure permission before sharing. Preparation sends nothing.

Give the four images and prompt to an approved image-to-image tool. Save the result as candidate.png. A provider may treat guides as visual references only. The import cannot prove which inputs were used. Preserve provider, prompt and job details with the raw output.

~~~sh
node tools/generative.mjs apply salon.png variant candidate.png 0.65
node tools/visual-review.mjs salon.png review.html variant
node tools/office-pilot.mjs salon.png examples/lounge.arq examples/views/areabranca.json estimate.html
~~~

Open review.html locally. Move the divider across openings, lights, furniture silhouettes and reflections. Inspect the raw variant and its drift map before evaluating the guided blend. The review embeds supplier data if present. Share the estimate separately. Print estimate.html to A4 with backgrounds enabled.

## Optional automation

Run `node tools/generative.mjs run salon.png variant trusted-adapter.mjs 0.65 prompt.txt` instead of prepare and apply. Only run code you trust. This launches a Node process with your privileges and environment. It may incur provider costs or transmit images. No adapter is selected by the project. The adapter receives one JSON document on stdin with request.json fields plus a png object keyed by filename with base64 values. Return one binary PNG on stdout within 180 seconds. Log to stderr. See tests/generative.mjs for an offline echo adapter. There is no bundled service account or hosted model.

## Review criteria

- Opaque 8-bit non-interlaced PNG, up to 48 MiB, 8.4 MP and 8192 pixels per side. Aspect ratio tolerance is 0.5%. Bilinear sampling matches resolution only.
- An edge is a two-pixel luminance difference of at least 40 levels. Red marks reference edges with no difference of at least 24 within two pixels in the raw result. Orange marks protected pixels with a channel difference above 32. The initial warning thresholds are 10% missing edges or 15% protected colour deviations. A frame without measurable edges also triggers review.
- Strength ranges from zero to one and defaults to 0.5. The blend locks the context, mask exclusions, frame border and segmentation or depth breaks. It feathers over five pixels and caps each channel change at 32 levels before strength. This cannot certify geometry or detect all invented details. Lighting and textures can trigger false alarms. Every variant stays pending.
- Keep the original and sidecars together. SHA-256 checks detect mixed files relative to the local reports. They do not authenticate the author. Never replace the reference with a derivative.

## Office walkthrough

The included legup.catalogue/1 export is fictional. For an office trial, map an authorized local export using examples/views/areabranca.json, update the render settings with the same catalogue and map each placement by SKU, type and colour. Render again. Export blocks a changed source, changed estimate, missing prices or unmatched placements. The estimate uses the original image, counts repeated SKUs and totals integer EUR cents. Confirm tax, delivery, installation and availability separately.

Record the project revision, supplier reference, actual dimensions, swatch and lighting conditions, reviewer, date, decisions and discrepancies. Check physical samples independently. No live Leg-Up access, supplier approval or independent office sign-off is implied.
