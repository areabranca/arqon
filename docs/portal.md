# Extension distribution

[Extensions and downloads](https://arqon.areabranca.pt/#extensions) provides installation guides, verified downloads and package availability. The SketchUp and VS Code builds are experimental. Test each desktop platform before changing its status.

## Build a complete website

Use Node 24, npm, Ruby 3.2+, zip and unzip on Linux. Start in the repository root.

```sh
npm run setup
npm --prefix site run setup
npm --prefix editors/build run setup
npm run portal
```

Upload the contents of dist/portal/website/ to the web root, including downloads/ and assets/. Serve .json as application/json, .wasm as application/wasm and .rbz and .vsix as application/octet-stream. Use HTTPS. Revalidate index.html and downloads/manifest.json on every visit. Keep versioned files available for older clients.

## GitHub Releases

Publish the matching release tag from main after CI passes. The distribution workflow checks the tag and release type, builds in a read-only job and uploads verified files using repository contents write permission in a separate job. It publishes the versioned manifest last. It never uses npm publishing credentials. Existing assets must match byte for byte. For recovery rerun the upload job with the same build artifact. If a release is locked or immutable, publish a corrected version instead of replacing its assets.

The static mirror works independently of GitHub. The online catalogue can also discover completed releases through the public GitHub API. Release downloads are linked to GitHub with SHA-256 from the release metadata. Local mirrors are checked in the browser before saving. Local hashes protect against missing or corrupted downloads, not compromise of the hosting origin. Release checksums do not sign installer binaries.

## Channels

Release candidates use experimental. Stable requires a stable release and explicit per-product approval in the distribution policy. A stable core alone cannot promote an extension. The npm panel checks each published rc version separately. If metadata is unavailable it shows no install command.

## Archicad developer kit

The experimental catalogue links to [Archicad 30](https://arqon.areabranca.pt/#extensions/archicad). The website bundle includes downloads/archicad.json and the versioned source ZIP. Keep both when deploying. The download is a development kit, separate from the installer manifest. Revalidate archicad.json and serve ZIP files as application/zip.

To refresh only this kit after building the website, run npm run build:archicad followed by node --experimental-strip-types tools/archicad-web.mjs dist/portal/website/downloads. Publish the ZIP before its metadata.

The Revit developer kit at #extensions/revit uses downloads/revit.json and a versioned source ZIP. npm run portal packages it after the Bridge tests. Source packages are separate from accepted desktop binaries.

The Blender extension is a separate experimental download. Deploy downloads/blender.json and the matching versioned ZIP together. The Blender workflow tests the ZIP in an isolated profile. Its release number is separate from the three numeric fields required by Blender.
