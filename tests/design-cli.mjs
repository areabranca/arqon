import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { loadConfigFromFile } from 'vite'
import { compile, designRequest, compareDesign, reviewDesign } from '../dist/sdk/index.js'

const config = async (command, mode) =>
  (await loadConfigFromFile({ command, mode }, 'studio/vite.config.ts')).config
test(
  'only the opt-in local server enables Codex, with a same-origin request and a typed CLI reply',
  { skip: process.platform === 'win32' },
  async () => {
    assert.equal((await config('build', 'codex')).plugins.length, 0)
    assert.equal((await config('serve', 'development')).plugins.length, 0)
    const c = await config('serve', 'codex')
    assert.equal(c.server.host, '127.0.0.1')
    assert.equal(c.server.cors, false)
    let handle
    c.plugins[0].configureServer({
      middlewares: {
        use(path, fn) {
          assert.equal(path, '/__arqon/design')
          handle = fn
        },
      },
    })
    const source = readFileSync('examples/design-house.arq', 'utf8')
    const { program, options } = JSON.parse(readFileSync('examples/design-program.json', 'utf8'))
    const [{ parentId, instruction, option }] = JSON.parse(
      readFileSync('examples/design-refinements.json', 'utf8'),
    )
    const request = await designRequest(source, program, compile)
    const dir = mkdtempSync(join(tmpdir(), 'arqon-codex-test-'))
    const path = process.env.PATH
    const home = process.env.HOME
    const reference = join(dir, '.agents', 'skills', 'areabranca-arqon', 'references')
    const criteria = join(reference, 'criterios-de-projeto.md')
    const first = '- **COB-01** Preferir a recolha exterior.'
    const list = (rows) =>
      [
        'Nota privada',
        '<!-- arqon:criterios -->',
        ...rows,
        '<!-- /arqon:criterios -->',
        'Fim privado',
      ].join('\r\n')
    const prompt = () => readFileSync(join(dir, 'prompt.txt'), 'utf8').split('\nDADOS\n')[0]
    try {
      process.env.HOME = dir
      // Restrict PATH to this fixture. Tests never start a real model.
      writeFileSync(
        join(dir, 'codex'),
        `#!${process.execPath}
const fs=require('node:fs'),args=process.argv
const input=fs.readFileSync(0,'utf8')
fs.writeFileSync(require('node:path').join(__dirname,'prompt.txt'),input)
const schema=JSON.parse(fs.readFileSync(args[args.indexOf('--output-schema')+1],'utf8'))
const requestId=schema.properties.requestId.enum[0]
if(!input.includes(requestId)||!input.includes('CasaJardim')||!args.includes('--ephemeral')||!args.includes('read-only'))process.exit(2)
const data=JSON.parse(input.split('\\nDADOS\\n')[1])
const options=data.format==='arqon.refine.v1'?[${JSON.stringify(option)}]:${JSON.stringify(options)}
fs.writeFileSync(args[args.indexOf('--output-last-message')+1],JSON.stringify({requestId,options}))`,
        { mode: 0o700 },
      )
      process.env.PATH = dir
      async function post(data, origin = 'http://127.0.0.1:5000') {
        const raw = Buffer.from(JSON.stringify({ request: data, feedback: '' }))
        const req = Object.assign(Readable.from([raw]), {
          method: 'POST',
          socket: { remoteAddress: '127.0.0.1', localPort: 5000 },
          headers: {
            'content-type': 'application/json',
            'content-length': String(raw.length),
            host: '127.0.0.1:5000',
            origin,
            'x-arqon-action': 'generate',
          },
        })
        let reply
        const response = Object.assign(new EventEmitter(), {
          statusCode: 200,
          setHeader() {},
          end(s) {
            reply = JSON.parse(s)
          },
        })
        await handle(req, response)
        return { status: response.statusCode, reply }
      }
      assert.equal((await post(request, 'http://127.0.0.1:5001')).status, 403)
      assert.equal((await post({ ...request, source: '' })).status, 400)
      assert.equal((await post(request)).status, 200)
      assert.doesNotMatch(prompt(), /Preferências de projeto da Areabranca/)
      mkdirSync(reference, { recursive: true })
      writeFileSync(criteria, list([first, first]))
      const duplicate = await post(request)
      assert.equal(duplicate.status, 422)
      assert.match(duplicate.reply.error, /Código repetido COB-01/)
      writeFileSync(criteria, list([first]).replace('<!-- /arqon:criterios -->', ''))
      assert.equal((await post(request)).status, 422)
      writeFileSync(criteria, list([first]))
      const { status, reply } = await post(request)
      assert.equal(status, 200, reply?.error)
      assert.match(prompt(), /COB-01 Preferir a recolha exterior/)
      assert.doesNotMatch(prompt(), /Nota privada|Fim privado|NOVO-02/)
      const result = await compareDesign(source, program, reply, compile)
      assert.equal(result.entries.length, 4)
      const study = { format: 'arqon.design-study.v1', program, reply }
      const review = await reviewDesign(source, study, compile)
      const refine = await review.prepareRefinement({ parentId, instruction })
      assert.equal((await post({ ...refine, instruction: 'Novo pedido' })).status, 400)
      writeFileSync(criteria, list([first, '- **NOVO-02** Conservar o jardim.']))
      const next = await post(refine)
      assert.equal(next.status, 200)
      assert.match(prompt(), /COB-01 .*NOVO-02 Conservar o jardim/)
      assert.doesNotMatch(prompt(), /Nota privada|Fim privado/)
      assert.equal(next.reply.options.length, 1)
      const checked = await reviewDesign(
        source,
        { ...study, refinements: [{ parentId, instruction, reply: next.reply }] },
        compile,
      )
      assert.equal(checked.report.refinements[0].change.estimateEUR, 2800)
    } finally {
      if (home === undefined) delete process.env.HOME
      else process.env.HOME = home
      process.env.PATH = path
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
