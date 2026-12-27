# @areabranca/arqon-viewer

Private preview distributed as a local tarball with the matching core package. Pass a compiled Arqon model from the Vite plugin or a server to a browser with WebGL 2. Give the empty host an explicit height. Import this module in browser code only.

```js
import { createViewer } from '@areabranca/arqon-viewer'
const viewer = createViewer(host, model, { mode: 'plan', onPick: console.log })
viewer.setMode('3d')
viewer.fit()
// When unmounting
viewer.dispose()
```

Use viewer.show(newModel) to replace a model while retaining the camera. Call fit() to reframe. The viewer is for inspection. Use Studio for authoring.
