# @areabranca/arqon-viewer

[Arqon website](https://arqon.areabranca.pt/) · [Playground](https://arqon.areabranca.pt/#play) · [Integration guide](https://arqon.areabranca.pt/#integrations)

Display a compiled Arqon building in plan or 3D. The viewer runs in a browser with WebGL 2 and works with plain JavaScript, TypeScript or React. It uses a shadow root so the controls stay inside your application’s layout.

## Install

Use matching versions of the viewer and [core](https://www.npmjs.com/package/@areabranca/arqon). Pin both packages because the two rc tags can move at different times.

```sh
npm install --save-exact @areabranca/arqon@1.0.0-rc.18.85 @areabranca/arqon-viewer@1.0.0-rc.18.85
```

## Load a model

Compile your source on the server and send the successful result’s model as JSON, or use the [Vite plugin](https://github.com/areabranca/arqon/blob/main/integrations/vite.config.js) to import a local file. Mount the viewer on the client in a sized element such as `<main style="height: 60vh"></main>`.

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

For a Vite application, save the function above in `viewer.ts` and use the following entry point.

```js
import { model } from './house.arq'
import { mountHouse } from './viewer'

const viewer = mountHouse(model)
if (import.meta.hot) import.meta.hot.dispose(() => viewer.dispose())
```

## Viewer API

| Method or option | Behaviour |
| --- | --- |
| `mode` | Start in `'3d'` (default) or `'plan'` |
| `onPick` | Receive an element key or null on selection changes |
| `show(model)` | Display a replacement model while retaining the camera |
| `setMode(mode)` | Switch between plan and 3D |
| `fit()` | Frame the current model |
| `dispose()` | Release rendering resources and remove the viewer on unmount |

With React, mount inside an effect and return a cleanup function. See the [React example](https://github.com/areabranca/arqon/blob/main/integrations/react/main.jsx) and [Vite example](https://github.com/areabranca/arqon/blob/main/integrations/vite/main.js). For editing, open [Arqon Studio](https://arqon-studio.areabranca.pt/).

## Test before publication

Install the two archives from the [release kit](https://github.com/areabranca/arqon/blob/main/docs/distribution.md) in a project next to them.

```sh
npm install ../areabranca-arqon-1.0.0-rc.18.85.tgz ../areabranca-arqon-viewer-1.0.0-rc.18.85.tgz
```

Apache-2.0 · [Report an issue](https://github.com/areabranca/arqon/issues)
