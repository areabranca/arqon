# RC.7 · User-supplied IFC references

## Try a local model

1. Open a metric STEP .ifc in Studio with **Open .arq / IFC**. Review the storeys, elevations, usable product count, height assignments and wall candidates. Close leaves the current project alone.
2. **Create IFC draft** starts a separate building. Each storey gets an empty `construction explicit reference` floor in elevation order. Floor height is the gap to the next level, with a provisional 3 m on top. Check this assumption before authoring. No placeholder rooms or slabs enter quantities.
3. Alternatively, **Attach to project** maps every storey to a distinct explicit floor at the same millimetre elevation. Confirm origin, horizontal axes and units visually. There is no coordinate registration or automatic georeferencing.
4. Choose **Author IFC** and inspect a wall. Conversion checks rectangular axis-aligned geometry, through cuts linked by void and fill relationships, net volume and existing wall junctions. A candidate may fail compilation. Door and window solids are proxies. A successful edit preserves product GlobalIds and hides their reference copies. Quantities and IFC4 export use authored geometry only.
5. Save the .arq and keep the original IFC. The link comment stores a SHA-256 digest and ordered destination floor names. Studio retains the two most recent attached references in memory. Reopen the exact file after reload or eviction. The original IFC bytes and meshes are never embedded in the project.
6. Open a revised IFC with the original connected. Check added, removed, changed and unchanged counts. Save the JSON report for identifiers. When a converted identity is affected, keep local geometry explicitly or cancel. Updating changes the reference link only. Undo restores the previous link.

## Limits

The offline HTML runs web-ifc in a worker. Open a local file or serve Studio in a secure context. The reader accepts up to 64 MiB, 128 distinct storey elevations, 20,000 geometry products and four million vertices and triangles combined. The worker times out after 120 seconds. Browser memory may impose smaller limits. Use metric SI length units (m, dm, cm, mm), horizontal levels and vertical placement axes. No IFCZIP, arbitrary tilted levels or federated alignment.

The class list in studio/ifc-reader.ts covers common architecture, structure and service products. Other classes are ignored. Spaces are displayed only in space-only results. Skipped and fallback counts concern scanned classes, including spaces. Containment and aggregation take priority. Otherwise the reader estimates a floor from the lower bound (upper for slabs) with a 150 mm allowance. Check those assignments manually.

Revision comparison matches displayed products by GlobalId and compares kind, storey identity, elevation, ordered world mesh rounded to millimetres and host fill identities. Retessellation may count as a change. Property-only edits and submillimetre movements may be missed. Regenerated IDs appear as removals and additions. A changed digest identifies different bytes, independent of geometry. No automatic merge or professional approval is implied.

## Replay

Run npm test for the generated IFC4 round trip, mapping, revision and invalid-file checks. For the browser pilot use Selective.ifc and Edited.ifc from the RC.6 two-host exercise. Create a draft from Selective, convert wall 0UEcPQQZf2ruz21iN4LQvo and save Converted.arq and Converted.ifc. Open Edited and save Revision.json before changing the link. Run the independent check with the dependencies in exchange/requirements.txt.

```sh
python exchange/check_reference.py path/to/pilot
```

The exported wall retained 1.3572736 m³ and its window GlobalId. Both changed identities were flagged. The other two products were unchanged. Envelope.ifc separately exercised elevations 0 and 3.24 m.

Opening the public Schependomlaan IFC2X3 design file directly yielded 3,491 displayed products on six levels. Of 508 geometric candidates, 253 compiled individually in a fresh draft. The other 255 crossed the lower storey limit. This differs from the curated four-level RC.6 pilot. Individual successes do not imply that combining all hosts preserves junctions.
