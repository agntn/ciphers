#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resultText, type ToolDefinition } from '@agntn/tools'
import { runCli, type CliHost } from '@agntn/tools/cli'
import { CipherError } from './core/errors.ts'
import type { createMcpServer } from './mcp.ts'
import { serverInfo } from './server-info.ts'
import { ciphersTools, zeroWidthHideTool } from './tools.ts'
import { version } from './version.ts'

/** The same file from `src/cli.ts` and `dist/cli.mjs`; the npm package ships no `src/`. */
const sourceMcp = new URL('../src/mcp.ts', import.meta.url)
const sourceMcpPath = fileURLToPath(sourceMcp)

/**
 * Narrows the module a runtime URL import returned, which TypeScript types as `any`.
 *
 * @param value - The imported module namespace.
 * @returns {boolean} Whether it exports the server.
 */
function isMcpModule(
  value: unknown,
): value is { readonly createMcpServer: typeof createMcpServer } {
  return typeof value === 'object' && value !== null && 'createMcpServer' in value
}

/**
 * A built bin inside a checkout serves the live source, as the Pi and OMP extensions do, so a local
 * server needs a restart after a change instead of `pnpm build`. Node refuses to strip types under
 * `node_modules`, so a copy there keeps the bundle, and so does the npm package, which ships no
 * `src/`. `CIPHERS_DIST=1` keeps it everywhere, for tests of the build.
 *
 * @returns {boolean} Whether the source is there to serve.
 */
function servesSource(): boolean {
  return (
    !import.meta.url.endsWith('.ts') &&
    process.env['CIPHERS_DIST'] !== '1' &&
    !sourceMcpPath.includes(`${sep}node_modules${sep}`) &&
    existsSync(sourceMcpPath)
  )
}

/**
 * Serves the live `src/mcp.ts` to 2025 and 2026 clients, from a URL the bundler can't follow.
 *
 * @returns {Promise<void>} Once the server listens.
 */
async function serveSourceMcp(): Promise<void> {
  const module: unknown = await import(sourceMcp.href)
  if (!isMcpModule(module)) throw new TypeError('The MCP module has no createMcpServer')
  /** A static import makes even `ciphers encode` load the MCP transport. */
  const { serveStdio } = await import('@agntn/tools/stdio')
  serveStdio(() => module.createMcpServer())
}

/**
 * A cipher that refuses its input says why in one line; anything else is a bug and keeps its stack.
 *
 * @param error - What a command threw.
 * @returns {boolean} Whether it prints as one line instead of a stack trace.
 */
function isRefusal(error: unknown): boolean {
  return error instanceof CipherError
}

/**
 * `conceal` prints its own answer: `runCli` cleans what it prints, and the direction marks three
 * of the four schemes write with would not survive that. `--json` escapes them, so it stays as is.
 */
const concealTool: ToolDefinition = {
  ...zeroWidthHideTool,
  execute: async (params, context) => {
    const result = await zeroWidthHideTool.execute(
      params as Parameters<typeof zeroWidthHideTool.execute>[0],
      context,
    )
    const host = context.host as CliHost | undefined
    if (host?.json !== false) return result
    process.stdout.write(`${resultText(result)}\n`)
    return { ...result, content: [] }
  },
}

const argv = process.argv.slice(2)
if (argv.length === 1 && argv[0] === 'mcp' && servesSource()) {
  await serveSourceMcp()
} else {
  await runCli(
    {
      name: 'ciphers',
      version,
      description: 'Educational and puzzle ciphers: encode, decode and analyze',
      tools: ciphersTools.map((tool) => (tool === zeroWidthHideTool ? concealTool : tool)),
      default: 'info',
      fallback: 'encode',
      mcp: serverInfo,
      expected: isRefusal,
    },
    argv,
  )
}
