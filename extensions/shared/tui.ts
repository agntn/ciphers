import { stripVTControlCharacters, toUSVString } from 'node:util'

/**
 * The part of the harness theme these renderers touch. `fg` is optional: a
 * harness may hand a renderer a bare object, and unstyled output still has to
 * read correctly.
 */
export interface OutputTheme {
  fg?(color: string, text: string): string
}

/** View state of the result row, as both harnesses report it. */
export interface RenderOptions {
  readonly expanded?: boolean
}

/**
 * A tool result as the harness hands it back to the renderer.
 *
 * `content` stays untyped because a harness models it as a union of text and
 * image parts, and an image part shares no field with a text one.
 */
export interface RenderedToolResult {
  readonly content?: ReadonlyArray<unknown>
}

/** Clip before wrapping. One line can fill the terminal, and Caesar brute force adds 24 more. */
const COLLAPSED_BODY_LINES = 10

/** Width one collapsed line gets before it is cut. */
const PREVIEW_LINE_WIDTH = 200

/**
 * Text scanned per collapsed line. Sanitizing only shortens a line, so a lead
 * this much wider than the preview still fills it, and a 10 000-character
 * ciphertext is never scanned whole for a 200-character preview.
 */
const COLLAPSED_SCAN_WIDTH = 2048

/** C0 and C1 bytes, which drive the terminal rather than print in it. */
// oxlint-disable-next-line no-control-regex
const CONTROL_BYTES = /[\u0000-\u001F\u007F-\u009F]/g

/**
 * Cut a string at a UTF-16 boundary without leaving half a surrogate pair.
 *
 * @param text - String to cut.
 * @param end - Exclusive code-unit boundary.
 * @returns {string} The safe prefix.
 */
function cutAt(text: string, end: number): string {
  const last = text.codePointAt(end - 1)!
  const crossesSurrogatePair = last > 0xffff || (last >= 0xd800 && last <= 0xdbff)
  return text.slice(0, crossesSurrogatePair ? end - 1 : end)
}

/**
 * Remove terminal controls and malformed UTF-16 from untrusted cipher output.
 *
 * @param text - Text crossing into the terminal renderer.
 * @returns {string} Safe printable text.
 */
function sanitize(text: string): string {
  return stripVTControlCharacters(toUSVString(text)).replaceAll(CONTROL_BYTES, ' ')
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${cutAt(text, max - 1)}…`
}

function previewLine(line: string): string {
  const lead = line.length > COLLAPSED_SCAN_WIDTH ? cutAt(line, COLLAPSED_SCAN_WIDTH) : line
  return clip(sanitize(lead), PREVIEW_LINE_WIDTH)
}

/**
 * Materialize a bounded line prefix and count the rest.
 *
 * @param body - Multiline result text.
 * @param expanded - Keep the full text when the row is open.
 * @returns {object} Retained lines and the hidden count.
 */
function takeLines(body: string, expanded: boolean): { lines: string[]; hidden: number } {
  const lines: string[] = []
  const format = expanded ? sanitize : previewLine
  let hidden = 0
  let cursor = 0

  while (cursor <= body.length) {
    const breakAt = body.indexOf('\n', cursor)
    const end = breakAt === -1 ? body.length : breakAt
    if (expanded || lines.length < COLLAPSED_BODY_LINES) lines.push(format(body.slice(cursor, end)))
    else hidden++
    if (breakAt === -1) break
    cursor = breakAt + 1
  }

  return { lines, hidden }
}

/**
 * Join text blocks without trimming cipher output.
 *
 * @param result - Mixed tool content.
 * @returns {string} Joined text blocks.
 */
function resultText(result: Readonly<RenderedToolResult>): string {
  const parts: string[] = []
  for (const part of result.content ?? []) {
    if (typeof part !== 'object' || part === null || !('text' in part)) continue
    if (typeof part.text === 'string') parts.push(part.text)
  }
  return parts.join('\n')
}

export function toolResultLines(
  result: Readonly<RenderedToolResult>,
  options: Readonly<RenderOptions>,
): { lines: string[]; hidden: number } {
  const body = resultText(result)
  return body ? takeLines(body, options.expanded === true) : { lines: [], hidden: 0 }
}

/**
 * Render a finished cipher result: a bounded preview while the row is
 * collapsed, the complete text once it is expanded.
 *
 * @param result - Tool result containing text or non-text content blocks.
 * @param options - Current expansion state.
 * @param theme - Optional harness color adapter.
 * @returns {string} Sanitized full output or a bounded preview.
 */
export function renderToolResult(
  result: Readonly<RenderedToolResult>,
  options: Readonly<RenderOptions>,
  theme: Readonly<OutputTheme>,
): string {
  const { lines, hidden } = toolResultLines(result, options)
  if (theme.fg) {
    for (const [index, line] of lines.entries()) lines[index] = theme.fg('toolOutput', line)
  }
  if (hidden > 0) {
    const more = `… ${hidden} more lines`
    lines.push(theme.fg ? theme.fg('muted', more) : more)
  }
  return lines.join('\n')
}

/** The tools whose output width the tool cannot bound, so both wrappers draw it as a preview. */
export const PREVIEWED_TOOLS: ReadonlySet<string> = new Set([
  'ciphers_encode',
  'ciphers_decode',
  'ciphers_caesar_brute',
  'ciphers_crib_drag',
  'ciphers_hidden_text_read',
  'ciphers_zero_width_read',
  'ciphers_zero_width_hide',
  'ciphers_whitespace_read',
  'ciphers_whitespace_hide',
  'ciphers_texts_align',
  'ciphers_key_recover',
])
