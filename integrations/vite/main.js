import { model } from '../example.arq'
import { createViewer } from '@areabranca/arqon-viewer'
const viewer = createViewer(document.querySelector('main'), model, { mode: 'plan' })
if (import.meta.hot) import.meta.hot.dispose(() => viewer.dispose())
