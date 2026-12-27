# Arqon for Revit 2027 · Windows x64 developer preview

RC.18.10 is an experimental, unsigned add-in. Test in a disposable local project. Revit desktop acceptance is pending. No Autodesk libraries are redistributed. The two commands exchange Bridge JSON. Use the offline converter for .arq.

## Try it without Revit

From a repository checkout run npm run setup and npm run build:revit, then change to dist/revit. For a downloaded kit, extract it and open its folder instead. With Node.js 22.12 or later run

```sh
node exchange.mjs level demo.arq input.json Ground
node exchange.mjs source input.json review.arq
```

Open review.arq in Arqon Studio. The demo has a rectangular 6 × 4 m slab, a 6 m basic wall, a door and a window. Outputs must be new paths. The converter compiles both source inputs and generated candidates locally.

## Install on a test workstation

Close Revit. In the source kit use Windows PowerShell, .NET 10 SDK and the locally installed Autodesk Revit 2027 API.

```powershell
.\build.ps1
.\install.ps1 -Assembly .\bin\Release\net10.0-windows\Arqon.Revit.dll
```

If you have the development bundle with a prebuilt Arqon.Revit.dll at the root, run only `.\install.ps1` after reviewing the script. The installer uses your current user's %APPDATA%/Autodesk/Revit/Addins/2027 folder and refuses to replace existing files. It writes Arqon.addin and Arqon-RC1810/Arqon.Revit.dll. To uninstall, close Revit and remove just that manifest and folder. Respect local policies for unsigned add-ins. No administrator access or change to execution policy is required by the script.

## Acceptance checklist

1. Open a test plan at project elevation zero with the next level at 3000 mm. The target needs a 200 mm basic wall type, 200 mm floor type and single-level wall-hosted door 900 × 2100 and window 1200 × 1300 mm types. Use families with standard type dimensions and centred insertion points. Ambiguity blocks the import.
2. In Add-Ins → External Tools choose Arqon | Import level and pick input.json. Review the types before accepting. A single transaction creates new elements and checks nominal geometry before commit. Import never merges. Running it twice can create duplicates.
3. Check the 2800 mm wall height, door offset 500 mm, window offset 2000 mm and sill 900 mm. Select the slab and wall and choose Arqon | Export selection. Hosted inserts are automatically included. Save to a new selection.json. The second file selection.json.types.json records type family, name and reported unpainted type material names by Revit UniqueId.
4. Run `node exchange.mjs source selection.json selected.arq`. Confirm dimensions in Studio and compare the external IDs with another export from the same project. Source comments preserve native labels. Newly created objects receive fresh Revit UniqueIds. Check single Undo, cancellation, incorrect level, unsupported cuts, missing and ambiguous types.
5. For a three-way geometry report run `node exchange.mjs compare base.json local.json incoming.json` on complete matching selections from the same project and level. The converter rejects mismatched selections. Use arqon-bridge review with explicit coverage and removed IDs for additions or removals. This reports changes only, excluding type sidecars, and does not write to Revit.

## Type mapping

For input.json, optionally supply input.json.types.json. Each key must be an externalId in the input. Omitted entries require exactly one compatible loaded type. For example, replace the example values with those reported by a reference export in the target document.

```json
{"Ground.Entry":{"family":"Single Flush","name":"900 x 2100 mm","materials":[]}}
```

The optional file matches names and the exact sorted set of material names from the type. It does not create families, import material definitions or change paint. Keep the sidecar separately when converting through .arq. It can be copied to the new input name only where external IDs still match.

## Limits

One active plan with a higher level. Whole mm in project coordinates. Rectangular flat slab without voids, centre-line unconnected vertical basic walls on X/Y with even mm thickness, doors at the wall base and rectangular window openings. Nominal extents only. No joins, family orientation, swing, shared coordinate transforms or complete solid equivalence. The .arq projection includes only supported walls, openings and slab on the specified floor. Other elements are excluded. Export rejects unrelated selected elements. The add-in does not load external models or execute supplied scripts.

The Windows workflow builds using hash-pinned Nice3point Revit API 2027.0.0 compile references. The local build script uses your Revit installation. A successful build alone cannot verify family placement, registration or UI behaviour.
