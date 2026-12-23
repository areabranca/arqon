import { compile } from '../sdk/index.js'
import { mount } from './view.js'
const sample = await (await fetch('/examples/materials.arq')).text()
mount(compile, sample)
