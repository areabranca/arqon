import type { Result } from '../sdk/model.js'

const maxBytes = 256 * 1024
const oversize = 'O projeto excede 256 KiB.'
async function readModel(url: URL, request: typeof fetch) {
  const response = await request(url, {
    credentials: 'omit',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok || response.redirected || !response.body)
    throw Error('Falha ao abrir o modelo no servidor.')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0,
    source = ''
  try {
    if (Number(response.headers.get('content-length')) > maxBytes) throw Error(oversize)
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return source + decoder.decode()
      bytes += value.length
      if (bytes > maxBytes) throw Error(oversize)
      source += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel()
  }
}

// Never interpret imported text as a list of URLs or open a local filesystem path.
export async function launchProject(
  url: URL,
  examples: Record<string, string>,
  compile: (s: string) => Result,
  request: typeof fetch = fetch,
) {
  const params = url.searchParams.getAll('project')
  const inline = url.hash.startsWith('#arq=')
  if (!inline && !params.length) return null
  if (params.length + Number(inline) !== 1) throw Error('Indique apenas um projeto.')
  let source: string, name: string
  if (inline) {
    if (url.hash.length > 3 * maxBytes + 5) throw Error(oversize)
    source = decodeURIComponent(url.hash.slice(5))
    name = 'Recebido.arq'
  } else {
    const p = params[0]!
    const example = Object.keys(examples).find((k) => k.toLowerCase() === p.toLowerCase())
    if (example) {
      name = example
      source = examples[name]!
    } else {
      if (
        !/^\/models\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}\.arq$/.test(p) ||
        !['https:', 'http:'].includes(url.protocol)
      )
        throw Error('Selecione um exemplo ou um ficheiro público /models/nome.arq neste servidor.')
      name = p.slice('/models/'.length)
      source = await readModel(new URL(p, url.origin), request)
    }
  }
  if (new TextEncoder().encode(source).length > maxBytes) throw Error(oversize)
  if (/^\s*import\b/m.test(source))
    throw Error('Abra as partes em conjunto ou forneça um projeto já reunido.')
  const result = compile(source)
  if (!result.success) throw Error(result.diagnostics[0]?.message ?? 'Projeto inválido.')
  if (inline) name = result.model.building + '.arq'
  return { name, source, good: source }
}
