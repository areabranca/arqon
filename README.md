# Arqon · 0.1.0-alpha.4

Describe a floor in text and inspect the compiled rooms in 3D. A dependency-free Rust compiler runs natively and as WebAssembly. The Three.js playground is a separate consumer of its JSON result.

## Try it

With Node 22 or newer, run `npm ci` and `npm start`. Visit http://127.0.0.1:4173. The compiled WASM is included. Drag to orbit, scroll to zoom and select a room. Change the Living minimum from 25 to 31 to see a diagnostic. Reset restores the example. Edits are in memory only. Run `node standalone.js` to generate an offline Arqon.html.

## Language

```arq
building Studio {
  floor Ground {
    height 2.8 m
    room Office {
      at (0 m, 0 m)
      size (4 m, 350 cm)
      min_area 12 m2
    }
  }
}
```

One building, one floor, positive height and one or more axis-aligned rooms in the order shown. Only min_area is optional. Identifiers start with an ASCII letter followed by letters, digits or underscores. Use // for line comments. Lengths accept m, cm and mm in whole millimetres up to 100 km magnitude. Area uses m2 or m². Coordinates start at the southwest corner, X east and Y north. Touching edges are allowed. Areas are rectangle areas without wall deductions.

The viewer merges shared boundaries and draws full-height walls by default. Cutaway reduces all walls to 25% height. Thickness is illustrative. This prototype has no wall topology, openings, engineering calculations, IFC exchange or permitting checks.

## SDK

```js
import {compile} from '@arqon/core'
import {readFileSync} from 'node:fs'
const result = compile(readFileSync('examples/courtyard.arq','utf8'))
console.log(result.success ? result.model.rooms : result.diagnostics)
```

ES modules with top-level await. Serve arqon.wasm beside index.js. The JS wrapper accepts up to 64 KiB. See index.d.ts for the result schema. The compiler reports the first error at the current token. Output lengths are metres and areas square metres.

## Develop

Use Rust 1.85.0 with rustup. Run:

```sh
rustup target add wasm32-unknown-unknown
cargo run -- examples/courtyard.arq
npm run build
npm test
npm pack
```

The native CLI exits 1 on language errors. Rebuild WASM before committing compiler changes. Include a small example and regression test with proposed syntax changes. Next up are explicit shared walls, openings and stable references between disciplines.

## Licence

Copyright 2026 Arqon contributors. Licensed under the [Apache License, Version 2.0](LICENSE).

Third-party components retain their own licences. The offline playground includes Three.js under MIT.
