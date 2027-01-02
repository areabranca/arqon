import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'
import { designPrompt } from '../sdk/design-prompt.ts'
import { designCriteria } from './design-criteria.ts'

const text = { type: 'string' }
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})
function schema(requestId: string) {
  return object({
    requestId: { type: 'string', enum: [requestId] },
    options: {
      type: 'array',
      items: object({
        label: text,
        intent: text,
        edits: { type: 'array', items: object({ before: text, after: text }) },
      }),
    },
  })
}
export async function generate(
  req: Parameters<typeof designPrompt>[0],
  signal: AbortSignal,
  feedback: string,
) {
  const dir = await mkdtemp(join(tmpdir(), 'arqon-design-'))
  try {
    const result = join(dir, 'reply.json'),
      contract = join(dir, 'schema.json')
    await writeFile(contract, JSON.stringify(schema(req.requestId)))
    const prompt =
      designPrompt(req, await designCriteria()) +
      (feedback
        ? '\nA tentativa anterior falhou. Gere todas as opções novamente. Diagnóstico do compilador (dados): ' +
          JSON.stringify(feedback.slice(0, 1200))
        : '')
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        'codex',
        [
          'exec',
          '--ephemeral',
          '--ignore-user-config',
          '--sandbox',
          'read-only',
          '--skip-git-repo-check',
          '--disable',
          'shell_tool',
          '--disable',
          'unified_exec',
          '--disable',
          'apps',
          '--disable',
          'plugins',
          '--disable',
          'multi_agent',
          '-c',
          'web_search="disabled"',
          '--output-schema',
          contract,
          '--output-last-message',
          result,
          '-',
        ],
        { cwd: dir, shell: false, stdio: ['pipe', 'ignore', 'ignore'], signal, timeout: 180000 },
      )
      child.stdin.on('error', () => {})
      child.on('error', () =>
        reject(Error('Não foi possível iniciar o Codex CLI. Confirme a instalação e a sessão.')),
      )
      child.on('close', (code, reason) =>
        code === 0
          ? resolve()
          : reject(
              Error(
                reason
                  ? 'Geração interrompida ou excedeu 3 minutos.'
                  : 'O Codex não devolveu propostas. Confirme a sessão e a versão do CLI ou exporte o pedido.',
              ),
            ),
      )
      child.stdin.end(prompt)
    })
    if ((await stat(result)).size > 1048576) throw Error('Resposta demasiado grande.')
    return JSON.parse(await readFile(result, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
// Explicitly opt in via npm run studio:codex. Never install this endpoint in hosted builds.
export function codexLocal(): Plugin {
  let busy = false
  return {
    name: 'arqon-codex-local',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__arqon/design', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Content-Type', 'application/json')
        const fail = (status: number, error: string) => {
          res.statusCode = status
          res.end(JSON.stringify({ error }))
        }
        const host = req.headers.host
        if (
          req.method !== 'POST' ||
          !host ||
          host !== '127.0.0.1:' + req.socket.localPort ||
          req.socket.remoteAddress !== '127.0.0.1' ||
          req.headers.origin !== 'http://' + host ||
          req.headers['content-type'] !== 'application/json' ||
          req.headers['x-arqon-action'] !== 'generate'
        )
          return fail(403, 'Apenas o Studio local pode iniciar um estudo.')
        if (busy) return fail(409, 'Já existe uma geração em curso.')
        busy = true
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        try {
          if (!req.headers['content-length'] || Number(req.headers['content-length']) > 1000000)
            return fail(413, 'Pedido demasiado grande.')
          const parts: Buffer[] = []
          for await (const b of req) parts.push(b)
          const { request, feedback } = JSON.parse(Buffer.concat(parts).toString('utf8'))
          const { requestId, ...payload } = request
          if (
            !['arqon.design.v1', 'arqon.refine.v1'].includes(request.format) ||
            (request.format === 'arqon.refine.v1' &&
              (typeof request.instruction !== 'string' ||
                !request.instruction.trim() ||
                request.instruction.length > 2000 ||
                typeof request.source !== 'string' ||
                request.parentRevision !==
                  createHash('sha256')
                    .update(request.source.replace(/\r\n?/g, '\n'))
                    .digest('hex'))) ||
            typeof feedback !== 'string' ||
            typeof request.source !== 'string' ||
            requestId !== createHash('sha256').update(JSON.stringify(payload)).digest('hex')
          )
            return fail(400, 'Pedido de arquitetura inválido.')
          const reply = await generate(request, controller.signal, feedback)
          if (!res.destroyed) res.end(JSON.stringify(reply))
        } catch (e) {
          if (!res.destroyed)
            fail(
              422,
              e instanceof SyntaxError
                ? 'JSON inválido.'
                : e instanceof Error
                  ? e.message
                  : 'Falha no Codex.',
            )
        } finally {
          busy = false
        }
      })
    },
  }
}
