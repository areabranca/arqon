import { compile } from '../sdk/index.js'
import { mount } from './view.js'
const samples = await Promise.all(
  ['components', 'materials'].map(async (name) => {
    const response = await fetch('/examples/' + name + '.arq')
    if (!response.ok) throw Error('Missing example ' + name)
    return response.text()
  }),
)
mount(compile, samples[0]!, { quinta: samples[1]! })
