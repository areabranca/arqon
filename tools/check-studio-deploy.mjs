import { publish } from './deploy-studio.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const html = readFileSync('studio/dist/hosted/index.html')
assert(html.equals(readFileSync('studio/dist/Arqon-Studio.html')))
const { version } = JSON.parse(readFileSync('package.json'))
assert(html.includes('<meta name="arqon-version" content="' + version + '">'))
const env = {
  CPANEL_HOST: 'panel.example.org',
  CPANEL_USER: 'demo',
  CPANEL_TOKEN: 'fixture',
  STUDIO_DIR: '/home/demo/public_html/studio',
}
for (const scenario of ['unsafe', 'api', 'wrong', 'cache', 'ok']) {
  const uploads = new Map()
  async function mock(url, options) {
    assert.equal(options.redirect, 'error')
    if (options.method === 'POST') {
      assert.equal(url, 'https://panel.example.org:2083/execute/Fileman/upload_files')
      assert.equal(options.headers.Authorization, 'cpanel demo:fixture')
      assert.equal(options.body.get('dir'), env.STUDIO_DIR)
      assert.equal(options.body.get('overwrite'), '1')
      const file = options.body.get('file-1')
      if (scenario === 'api') return Response.json({ status: 0 })
      uploads.set(file.name, file)
      return Response.json({ status: 1 })
    }
    assert.equal(new URL(url).origin, 'https://arqon-studio.areabranca.pt')
    assert.equal(options.headers, undefined)
    const name = new URL(url).pathname.slice(1) || 'index.html'
    return new Response(
      scenario === 'wrong' || (scenario === 'cache' && name === 'index.html')
        ? 'old'
        : uploads.get(name),
    )
  }
  const execute = () =>
    publish(
      scenario === 'unsafe' ? { ...env, STUDIO_DIR: '/home/demo/public_html' } : env,
      html,
      mock,
      async () => {},
    )
  if (scenario === 'ok') await execute()
  else
    await assert.rejects(
      execute,
      new RegExp(
        {
          unsafe: 'dedicated',
          api: 'refused',
          wrong: 'probe failed',
          cache: 'Public Studio differs',
        }[scenario],
      ),
    )
  assert.equal(uploads.has('index.html'), ['cache', 'ok'].includes(scenario))
}
console.log(
  'Studio release bytes, cPanel upload, path rejection and public verification passed (simulator)',
)
