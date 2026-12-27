import { resolveProject } from './modules.js'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import {
  declarationsFor,
  formatDiagnostic,
  idsFromModel,
  moduleSource,
  type ArqModule,
} from './arq.js'
import type { Diagnostic, Result } from './model.js'
import { createCompiler } from './runtime.js'

export interface ArqonPluginOptions {
  projectModule?: string
}

interface ValidState {
  source: string
  result: Extract<Result, { success: true }>
  code: string
}

function arqPath(id: string) {
  return id.split('?')[0] ?? id
}

function isArq(id: string) {
  return arqPath(id).endsWith('.arq')
}

export function arqon(options: ArqonPluginOptions = {}): Plugin {
  const projectModule = options.projectModule ?? '@areabranca/arqon/project'
  const lastValid = new Map<string, ValidState>()
  const queues = new Map<string, Promise<void>>()
  const parts = new Map<string, Set<string>>()
  let watchMode = false
  let compile: ((source: string) => Result) | undefined

  async function compiler() {
    if (!compile) {
      const bytes = new Uint8Array(await readFile(new URL('./arqon.wasm', import.meta.url)))
      compile = await createCompiler(bytes)
    }
    return compile
  }

  function enqueue(file: string, task: () => void | Promise<void>) {
    const next = (queues.get(file) ?? Promise.resolve()).then(task, task)
    queues.set(
      file,
      next.then(
        () => undefined,
        () => undefined,
      ),
    )
    return next
  }

  async function compileFile(file: string, source: string) {
    let location: ReturnType<typeof resolveProject>['locations'] | undefined
    const dependencies = new Set<string>()
    parts.set(file, dependencies)
    if (/^\s*import\b/m.test(source)) {
      try {
        const project = resolveProject(basename(file), (name) => {
          if (name === basename(file)) return source
          const sibling = join(dirname(file), name)
          dependencies.add(sibling)
          const stat = lstatSync(sibling)
          if (!stat.isFile() || stat.size > 262144)
            throw Error('Expected a local .arq part up to 256 KiB')
          return readFileSync(sibling, 'utf8')
        })
        source = project.source
        location = project.locations
      } catch (e) {
        const diagnostics = [{ code: 'Import', line: 1, message: String(e) }]
        return {
          result: { success: false as const, diagnostics },
          code: '',
          stale: true as const,
          diagnostics,
        }
      }
    }
    const result = (await compiler())(source)
    if (!result.success && location) {
      for (const d of result.diagnostics) {
        const at = location[d.line - 1]
        if (at) d.message = at.file + ':' + at.line + ' · ' + d.message
      }
    }
    if (result.success) {
      const code = moduleSource(source, result, projectModule)
      lastValid.set(file, { source, result, code })
      writeFileSync(file + '.d.ts', declarationsFor(idsFromModel(result.model)))
      return { result, code, stale: false as const, diagnostics: [] as Diagnostic[] }
    }
    return { result, code: '', stale: true as const, diagnostics: result.diagnostics }
  }

  return {
    name: 'arqon',
    enforce: 'pre',
    configResolved(config) {
      watchMode = config.command === 'serve'
    },
    async handleHotUpdate(ctx) {
      if (!isArq(ctx.file)) return
      const roots = [...parts].filter(([, deps]) => deps.has(ctx.file)).map(([root]) => root)
      const affected = new Set(ctx.modules)
      for (const root of roots) {
        await enqueue(root, () => compileFile(root, readFileSync(root, 'utf8')).then(() => {}))
        for (const m of ctx.server.moduleGraph.getModulesByFile(root) ?? []) affected.add(m)
      }
      if (!roots.length || parts.has(ctx.file))
        await enqueue(ctx.file, async () => {
          const source = readFileSync(ctx.file, 'utf8')
          const compiled = await compileFile(ctx.file, source)
          if (!compiled.result.success && !lastValid.has(ctx.file)) {
            const diagnostic = compiled.diagnostics[0]
            throw new Error(
              diagnostic
                ? formatDiagnostic(basename(ctx.file), diagnostic)
                : basename(ctx.file) + ': invalid .arq source',
            )
          }
        })
      for (const mod of affected) ctx.server.moduleGraph.invalidateModule(mod)
      return [...affected]
    },
    async transform(source, id) {
      if (!isArq(id)) return
      const file = arqPath(id)
      const compiled = await compileFile(file, source)
      for (const path of parts.get(file) ?? []) this.addWatchFile(path)
      if (compiled.result.success) return compiled.code
      const diagnostic = compiled.diagnostics[0]
      const message = diagnostic
        ? formatDiagnostic(basename(file), diagnostic)
        : basename(file) + ': invalid .arq source'
      const previous = lastValid.get(file)
      if (watchMode && previous) {
        this.warn(message + ' · Showing last valid model')
        return moduleSource(source, previous.result, projectModule, true, compiled.diagnostics)
      }
      this.error(message)
    },
  }
}

export type { ArqModule }
