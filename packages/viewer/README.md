# @areabranca/arqon-viewer

Inspect a compiled Arqon model in plan or 3D. This experimental browser package requires WebGL 2 and a matching version of [@areabranca/arqon](https://www.npmjs.com/package/@areabranca/arqon).

## Try the release candidate

From a project next to the two extracted [release kit](https://github.com/areabranca/arqon/blob/main/docs/distribution.md) archives, install both together.

```sh
npm install ../areabranca-arqon-1.0.0-rc.18.3.tgz ../areabranca-arqon-viewer-1.0.0-rc.18.3.tgz
```

With the [Vite plugin](https://github.com/areabranca/arqon/blob/main/integrations/vite.config.js) configured, add `<main style="height: 60vh"></main>` and import this module on the client.

```ts
import { createViewer } from '@areabranca/arqon-viewer'
import type { Model } from '@areabranca/arqon'

export function mountHouse(model: Model) {
  const host = document.querySelector('main')
  if (!host) throw new Error('Missing viewer host')
  const viewer = createViewer(host, model, { mode: 'plan', onPick: console.log })
  viewer.setMode('3d')
  viewer.fit()
  return viewer
}
```

Pass the model exported by your `.arq` module to `mountHouse(model)`. Use `viewer.show(newModel)` to retain the camera and `viewer.fit()` to reframe. Call `viewer.dispose()` on unmount. See the [React example](https://github.com/areabranca/arqon/blob/main/integrations/react/main.jsx) for cleanup and [Studio](https://arqon-studio.areabranca.pt/) for authoring.
