import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { ExtensionAPI } from '@oh-my-pi/pi-coding-agent'
import { registerOmpTools, type OmpRenderers } from '@agntn/tools/omp'
import stringWidth from 'string-width'
import type * as CiphersTools from '../../dist/tools.d.mts'
import { PREVIEWED_TOOLS, toolResultLines } from '../shared/tui.ts'

const sourceModulePath = fileURLToPath(new URL('../../src/tools.ts', import.meta.url))

/**
 * Both specifiers stay literal: compiled OMP resolves bare imports only where it sees them.
 *
 * @returns {Promise<typeof CiphersTools>} The tool definitions.
 */
function loadTools(): Promise<typeof CiphersTools> {
  return (
    existsSync(sourceModulePath) ? import('../../src/tools.ts') : import('../../dist/tools.mjs')
  ) as Promise<typeof CiphersTools>
}

let graphemes: Intl.Segmenter | undefined

function wrapLine(text: string, width: number): string[] {
  if (stringWidth(text) <= width) return [text]
  const rows: string[] = []
  let row = ''
  let used = 0
  graphemes ??= new Intl.Segmenter()
  for (const { segment } of graphemes.segment(text)) {
    const cells = stringWidth(segment)
    const size = cells > width ? 1 : cells
    if (used + size > width) {
      rows.push(row)
      row = ''
      used = 0
    }
    row += cells > width ? '…' : segment
    used += size
  }
  rows.push(row)
  return rows
}

const renderPreview: NonNullable<OmpRenderers['renderResult']> = (result, options, theme) => {
  const { lines, hidden } = toolResultLines(result, options)
  let cached: { width: number; rows: string[] } | undefined
  return {
    render(width) {
      if (cached?.width === width) return cached.rows
      const rows: string[] = []
      const room = Math.max(1, width)
      const append = (color: 'toolOutput' | 'muted', line: string) => {
        for (const row of wrapLine(line, room)) {
          rows.push(theme.fg ? theme.fg(color, row) : row)
        }
      }
      for (const line of lines) append('toolOutput', line)
      if (hidden > 0) append('muted', `… ${hidden} more lines`)
      cached = { width, rows }
      return rows
    },
  }
}

/**
 * Registers the cipher tools as OMP discoverable tools; the library loads on the first call.
 *
 * @param omp - OMP extension API supplied by the host.
 */
export default async function ciphersExtension(omp: ExtensionAPI): Promise<void> {
  const { ciphersTools, callSummaries } = await loadTools()
  const renderers = Object.fromEntries(
    ciphersTools.map((tool): [string, OmpRenderers] => [
      tool.name,
      {
        describeCall: callSummaries[tool.name],
        ...(PREVIEWED_TOOLS.has(tool.name) ? { renderResult: renderPreview } : {}),
      },
    ]),
  )
  registerOmpTools(omp, ciphersTools, { renderers })
}
