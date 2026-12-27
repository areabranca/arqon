import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const site = 'https://arqon-studio.areabranca.pt/'
export async function publish(env, html, request = fetch, pause = sleep) {
  const { CPANEL_HOST: host, CPANEL_USER: user, CPANEL_TOKEN: token, STUDIO_DIR: dir } = env
  if (
    !host ||
    !/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i.test(host) ||
    !user ||
    !/^\w+$/.test(user) ||
    !token ||
    !dir ||
    !/^\/home\d*\/[\w-]+\/(?:[\w.-]+\/)*[\w.-]+$/.test(dir) ||
    dir.split('/').some((s) => s === '.' || s === '..') ||
    dir.split('/')[2] !== user ||
    /^\/home\d*\/[^/]+\/public_html$/.test(dir)
  )
    throw Error(
      'Check CPANEL_HOST, CPANEL_USER, CPANEL_TOKEN and the dedicated absolute STUDIO_DIR without trailing slash.',
    )
  const endpoint = 'https://' + host + ':2083/execute/Fileman/upload_files'
  async function upload(name, bytes) {
    const body = new FormData()
    body.set('dir', dir)
    body.set('overwrite', '1')
    body.set(
      'file-1',
      new Blob([bytes], { type: name.endsWith('.html') ? 'text/html' : 'text/plain' }),
      name,
    )
    const res = await request(endpoint, {
      method: 'POST',
      headers: { Authorization: 'cpanel ' + user + ':' + token },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
    })
    if (!res.ok) throw Error('cPanel upload HTTP ' + res.status)
    const result = await res.json()
    if (result.status !== 1 || result.errors?.length)
      throw Error('cPanel refused upload. Check permissions, directory and upload limits.')
  }
  async function verify(path, expected) {
    for (const delay of [0, 2000, 6000, 12000]) {
      if (delay) await pause(delay)
      try {
        const res = await request(site + path + '?verify=' + randomUUID(), {
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(45000),
        })
        if (res.ok && Buffer.from(await res.arrayBuffer()).equals(expected)) return
      } catch {
        /* Retry only the public read. */
      }
    }
    throw Error(
      path
        ? 'Studio directory probe failed. No index uploaded.'
        : 'Public Studio differs. Check caches and restore the previous index if necessary.',
    )
  }
  const marker = Buffer.from(randomUUID())
  await upload('arqon-deploy-check.txt', marker)
  await verify('arqon-deploy-check.txt', marker)
  await upload('index.html', html)
  await verify('', html)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const html = readFileSync('studio/dist/hosted/index.html')
  const { version } = JSON.parse(readFileSync('package.json'))
  if (
    process.env.GITHUB_REF !== 'refs/tags/v' + version ||
    !html.includes('<meta name="arqon-version" content="' + version + '">')
  )
    throw Error('Studio, package and release must match.')
  await publish(process.env, html)
  console.log('Verified ' + site + ' v' + version)
}
