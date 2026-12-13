import { namePatterns, packedPage } from './name-data.ts'

/** Unicode 17, section 3.12. The silent leading ieung contributes nothing. */
const initials = [
  'G',
  'GG',
  'N',
  'D',
  'DD',
  'R',
  'M',
  'B',
  'BB',
  'S',
  'SS',
  '',
  'J',
  'JJ',
  'C',
  'K',
  'T',
  'P',
  'H',
]
const vowels = [
  'A',
  'AE',
  'YA',
  'YAE',
  'EO',
  'E',
  'YEO',
  'YE',
  'O',
  'WA',
  'WAE',
  'OE',
  'YO',
  'U',
  'WEO',
  'WE',
  'WI',
  'YU',
  'EU',
  'YI',
  'I',
]
const finals = [
  '',
  'G',
  'GG',
  'GS',
  'N',
  'NJ',
  'NH',
  'D',
  'L',
  'LG',
  'LM',
  'LB',
  'LS',
  'LT',
  'LP',
  'LH',
  'M',
  'B',
  'BS',
  'S',
  'SS',
  'NG',
  'J',
  'C',
  'K',
  'T',
  'P',
  'H',
]

let pages: Map<number, readonly string[]> | undefined

/**
 * A blank slot skips a code point, not the previous name.
 * @param packed - Shared prefix lengths in base 36, then suffixes.
 * @returns {string[]} Names indexed by the low byte.
 */
function unpack(packed: string): string[] {
  let previous = ''
  const names = packed.split('|')
  for (const [index, entry] of names.entries()) {
    if (!entry) continue
    previous = previous.slice(0, Number.parseInt(entry.slice(0, 1), 36)) + entry.slice(1)
    names[index] = previous
  }
  return names
}

/**
 * @param point - Unicode code point.
 * @returns {string | undefined} A name with a hexadecimal suffix.
 */
function patternedName(point: number): string | undefined {
  for (const [first, last, prefix] of namePatterns()) {
    if (point >= first && point <= last) return prefix + point.toString(16).toUpperCase()
  }
  return undefined
}

/**
 * Unpack only the pages the text visits.
 * @param point - Unicode code point.
 * @returns {string | undefined} Unicode name or control label.
 */
export function characterName(point: number): string | undefined {
  if (point >= 0xac00 && point <= 0xd7a3) {
    const offset = point - 0xac00
    const pair = Math.floor(offset / 28)
    return `HANGUL SYLLABLE ${initials[Math.floor(pair / 21)]}${vowels[pair % 21]}${finals[offset % 28]}`
  }
  const index = point >> 8
  pages ??= new Map()
  let page = pages.get(index)
  if (page === undefined) {
    const packed = packedPage(index)
    if (packed === undefined) return patternedName(point)
    page = unpack(packed)
    pages.set(index, page)
  }
  const name = page?.[point & 255]
  return name || patternedName(point)
}
