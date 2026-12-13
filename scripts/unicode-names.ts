import { hash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Run with the unpacked Unicode 17.0.0 UCD directory. */
const directory = process.argv[2]
if (!directory) throw new Error('Pass the Unicode 17.0.0 UCD directory')
const checksums = {
  'extracted/DerivedName.txt': '019758bbe6c756c40fca6d505187ea660c5e195533e2ff2c841963a212c9d369',
  'UnicodeData.txt': '2e1efc1dcb59c575eedf5ccae60f95229f706ee6d031835247d843c11d96470c',
  'NameAliases.txt': '793f6f1e4d15fd90f05ae66460191dc4d75d1fea90136a25f30dd6a4cb950eac',
}
const lines = (file: keyof typeof checksums) => {
  const data = readFileSync(join(directory, file))
  if (hash('sha256', data) !== checksums[file]) throw new Error(`Expected Unicode 17.0.0 ${file}`)
  return data.toString().split('\n')
}
const derived = lines('extracted/DerivedName.txt')
const names = new Map<number, string>()
const patterns: [number, number, string][] = []
for (const line of derived) {
  if (!line || line.startsWith('#')) continue
  const [range = '', name = ''] = line.split(/\s*;\s*/)
  const [first = 0, last = first] = range.split('..').map((hex) => Number.parseInt(hex, 16))
  if (name.endsWith('*')) patterns.push([first, last, name.slice(0, -1)])
  else if (first < 0xac00 || first > 0xd7a3) names.set(first, name)
}

/** Keep the old control labels where Unicode 1.0 had one. */
for (const line of lines('UnicodeData.txt')) {
  const fields = line.split(';')
  if (fields[2] === 'Cc' && fields[10]) names.set(Number.parseInt(fields[0] ?? '', 16), fields[10])
}
for (const line of lines('NameAliases.txt')) {
  const [hex = '', alias = '', kind] = line.split(';')
  const point = Number.parseInt(hex, 16)
  if (point < 0xa0 && (kind === 'control' || kind === 'figment') && !names.has(point)) {
    names.set(point, alias)
  }
}

const pages = new Map<number, string[]>()
for (const [point, name] of names) {
  const index = point >> 8
  let page = pages.get(index)
  if (!page) {
    page = []
    pages.set(index, page)
  }
  page[point & 255] = name
}

const pack = (page: readonly string[]) => {
  let previous = ''
  return page
    .map((name) => {
      let shared = 0
      while (shared < 35 && shared < name.length && previous[shared] === name[shared]) shared++
      previous = name
      return shared.toString(36) + name.slice(shared)
    })
    .join('|')
}

const rows = [...pages].map(([index, page]) => `    ${index}: '${pack(page)}',`)
const ranges = patterns.map(([first, last, prefix]) => `    [${first}, ${last}, '${prefix}'],`)
writeFileSync(
  new URL('../src/core/name-data.ts', import.meta.url),
  `/** Unicode 17.0.0 DerivedName.txt, packed by scripts/unicode-names.ts. */
let pages: Readonly<Record<number, string>> | undefined
let patterns: readonly (readonly [number, number, string])[] | undefined

/**
 * Keep the name table off the import path.
 * @param index - Code point without its low byte.
 * @returns {string | undefined} One packed page.
 */
export function packedPage(index: number): string | undefined {
  pages ??= {
${rows.join('\n')}
  }
  return pages[index]
}

/**
 * The asterisk in DerivedName.txt stands for the code point in hex.
 * @returns {readonly (readonly [number, number, string])[]} Ranges and prefixes.
 */
export function namePatterns(): readonly (readonly [number, number, string])[] {
  patterns ??= [
${ranges.join('\n')}
  ]
  return patterns
}
`,
)
