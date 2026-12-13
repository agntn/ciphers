import { Cipher } from '../../core/cipher.ts'
import { CipherError, InvalidOptionError, MissingOptionError } from '../../core/errors.ts'
import type { CipherBaseOptions, CipherInfo, CipherResult, VicOptions } from '../../core/types.ts'
import { buildColumnOrder, decodeColumnar, encodeColumnar } from '../../core/utils.ts'

/**
 * Zero comes last in VIC, never before one.
 * @param digits - A numeric key.
 * @returns {string} A keyword for the ordinary column sorter.
 */
function columnKey(digits: string): string {
  return digits.replaceAll('0', 'A')
}

function sequence(key: string): string {
  return buildColumnOrder(columnKey(key))
    .map((rank) => (rank + 1) % 10)
    .join('')
}

function chain(seed: string, count: number): string {
  let digits = seed
  for (let i = 0; i < count; i++) digits += (Number(digits[i]) + Number(digits[i + 1])) % 10
  return digits.slice(seed.length)
}

function digitGroup(value: unknown, name: 'date' | 'indicator'): string {
  if (value === undefined) throw new MissingOptionError(name)
  const length = name === 'date' ? 6 : 5
  if (typeof value !== 'string' || value.length !== length || /\D/.test(value)) {
    throw new InvalidOptionError(
      name,
      value,
      `expected ${length} digits, including any leading zeros`,
    )
  }
  return value
}

function phrase(value: unknown): string {
  if (value === undefined) throw new MissingOptionError('key')
  const letters = typeof value === 'string' ? value.replaceAll(/\s/g, '').slice(0, 20) : ''
  if (!/^(?:[A-Za-z]{20}|[А-Яа-я]{20})$/.test(letters)) {
    throw new InvalidOptionError('key', value, 'start with 20 letters, all A-Z or all А-Я')
  }
  return letters.toUpperCase()
}

function widths(last: string, personalNumber: unknown): [number, number] {
  if (personalNumber === undefined) throw new MissingOptionError('personalNumber')
  if (
    typeof personalNumber !== 'number' ||
    !Number.isInteger(personalNumber) ||
    personalNumber < 1
  ) {
    throw new InvalidOptionError('personalNumber', personalNumber, 'expected a positive integer')
  }
  const right = last.at(-1)!
  const left = last.split('').findLast((digit) => digit !== right)
  if (left === undefined) throw new CipherError('VIC line P needs two different digits')
  const first = personalNumber + Number(left)
  const second = personalNumber + Number(right)
  if (first + second > 50) {
    throw new InvalidOptionError(
      'personalNumber',
      personalNumber,
      'both keys must fit in the 50 digits of lines K to P',
    )
  }
  return [first, second]
}

export interface VicKeys {
  a: string
  b: string
  c: string
  d: string
  e1: string
  e2: string
  f: string
  g: string
  h: string
  j: string
  k: string
  l: string
  m: string
  n: string
  p: string
  q: string
  r: string
  s: string
  first: readonly number[]
  second: readonly number[]
}

function derive(options: Readonly<CipherBaseOptions>, indicator: string): VicKeys {
  const date = digitGroup(options.date, 'date')
  const key = phrase(options.key)
  const difference = Array.from(
    indicator,
    (digit, i) => (Number(digit) + 10 - Number(date[i])) % 10,
  ).join('')
  const e1 = sequence(key.slice(0, 10))
  const e2 = sequence(key.slice(10))
  const f = difference + chain(difference, 5)
  const g = Array.from(f, (digit, i) => (Number(digit) + Number(e1[i])) % 10).join('')
  const h = Array.from(g, (digit) => e2[(Number(digit) + 9) % 10]).join('')
  const block = chain(h, 50)
  const p = block.slice(40)
  const [first, second] = widths(p, options.personalNumber)
  const breeders = encodeColumnar(block, columnKey(h))
  const q = breeders.slice(0, first)
  const r = breeders.slice(first, first + second)
  return {
    a: indicator,
    b: date.slice(0, 5),
    c: difference,
    d: key,
    e1,
    e2,
    f,
    g,
    h,
    j: sequence(h),
    k: block.slice(0, 10),
    l: block.slice(10, 20),
    m: block.slice(20, 30),
    n: block.slice(30, 40),
    p,
    q,
    r,
    s: sequence(p),
    first: buildColumnOrder(columnKey(q)).map((rank) => rank + 1),
    second: buildColumnOrder(columnKey(r)).map((rank) => rank + 1),
  }
}

/**
 * Follow Kahn's worksheet without encrypting a message.
 * @param options - Phrase, date, personal number and five visible indicator digits.
 * @returns {VicKeys} Lines A to S and both sets of column numbers, starting at one.
 */
export function deriveVicKeys(options: Readonly<VicOptions & { indicator: string }>): VicKeys {
  return derive(options, digitGroup(options?.indicator, 'indicator'))
}

/**
 * Read the unshaded cells first, then the staircases.
 * @param length - Digits in the second tableau.
 * @param ranks - One-based column numbers.
 * @yields {number} The next cell to fill.
 */
function* disruption(length: number, ranks: readonly number[]): Generator<number> {
  const width = ranks.length
  for (const shaded of [false, true]) {
    let next = 1
    let split = 0
    for (let row = 0; row < length; row += width) {
      if (split === 0) {
        split = ranks.indexOf(next)
        next = (next % width) + 1
      }
      const end = Math.min(row + (shaded ? width : split), length)
      for (let i = row + (shaded ? split : 0); i < end; i++) yield i
      split = (split + 1) % (width + 1)
    }
  }
}

function transpose(digits: string, keys: Readonly<VicKeys>): string {
  const columns = encodeColumnar(digits, columnKey(keys.q))
  const rows: string[] = []
  let i = 0
  for (const position of disruption(digits.length, keys.second)) rows[position] = columns[i++]!
  return encodeColumnar(rows.join(''), columnKey(keys.r))
}

function untranspose(digits: string, keys: Readonly<VicKeys>): string {
  const rows = decodeColumnar(digits, columnKey(keys.r))
  let columns = ''
  for (const position of disruption(digits.length, keys.second)) columns += rows[position]
  return decodeColumnar(columns, columnKey(keys.q))
}

/** The slash switches to tripled digits and back. */
interface Board {
  codes: ReadonlyMap<string, string>
  letters: ReadonlyMap<string, string>
  shift: string
}

function checkerboard(keys: Readonly<VicKeys>): Board {
  const cells = /^[А-Я]/.test(keys.d)
    ? 'СНЕГОПА   БЖ.К№РФЧЫЮВЗ,Л/ТХШЬЯДИ@М^УЦЩЭ*'
    : 'AT ONE SIRBCDFGHJKLMPQUVWXYZ./'
  const codes = new Map<string, string>()
  const letters = new Map<string, string>()
  const prefixes = ['']
  for (let i = 0; i < cells.length; i++) {
    const digit = keys.s[i % 10]!
    const letter = cells[i]!
    if (letter === ' ') {
      prefixes.push(digit)
      continue
    }
    const code = prefixes[Math.floor(i / 10)]! + digit
    codes.set(letter, code)
    letters.set(code, letter)
  }
  return { codes, letters, shift: codes.get('/')! }
}

function substitute(text: string, keys: Readonly<VicKeys>): string {
  const { codes, shift } = checkerboard(keys)
  let digits = ''
  let numeric = false
  for (const letter of text.replaceAll(/[a-zа-я]/g, (c) => c.toUpperCase())) {
    const number = /\d/.test(letter)
    const code = codes.get(letter)
    if (!number && (code === undefined || letter === '/')) continue
    if (number !== numeric) digits += shift
    numeric = number
    digits += number ? letter.repeat(3) : code
  }
  return numeric ? digits + shift : digits
}

/**
 * A broken code shouldn't cost us the whole worksheet.
 * @param digits - Coordinates in the original order.
 * @param keys - Phrase and checkerboard header.
 * @returns {string} Board text with a replacement character for each broken code.
 */
function readBoard(digits: string, keys: Readonly<VicKeys>): string {
  const { letters, shift } = checkerboard(keys)
  let text = ''
  let numeric = false
  for (let i = 0; i < digits.length;) {
    const digit = digits[i]!
    if (numeric && digits.startsWith(digit.repeat(3), i)) {
      text += digit
      i += 3
    } else if (digits.startsWith(shift, i)) {
      numeric = !numeric
      i += 2
    } else {
      const code = letters.has(digit) ? digit : digits.slice(i, i + 2)
      text += numeric ? '�' : (letters.get(code) ?? '�')
      numeric = false
      i += code.length
    }
  }
  return numeric ? text + '�' : text
}

function nullDigits(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value !== 'string' || !/^\d{0,4}$/.test(value)) {
    throw new InvalidOptionError('nulls', value, 'expected up to four padding digits')
  }
  return value
}

function indicatorOffset(length: number, date: string): number {
  const position = Number(date[5]) || 10
  return Math.max(0, length - 5 * (position - 1))
}

export class Vic extends Cipher {
  name(): string {
    return 'vic'
  }

  info(): CipherInfo {
    return {
      name: 'vic',
      label: 'VIC',
      category: 'classical',
      family: 'fractionation',
      selfInverse: false,
      description: 'A straddling checkerboard followed by two transpositions, the second with gaps',
      worksOn:
        'AT ONE SIR for Latin keys or СНЕГОПА for Russian keys, digits tripled, the rest dropped',
      options: [
        {
          name: 'key',
          type: 'string',
          required: true,
          description: 'First 20 letters of the phrase, A-Z or А-Я, ignoring spaces',
        },
        {
          name: 'date',
          type: 'string',
          required: true,
          description: 'Six digits, the last counts groups from the end (0 means ten)',
        },
        {
          name: 'personalNumber',
          type: 'number',
          required: true,
          description: 'Positive integer added to both column counts, at most 50 columns in total',
        },
        {
          name: 'indicator',
          type: 'string',
          required: false,
          description: 'Five digits required to encode. Decode reads them from the message',
        },
        {
          name: 'nulls',
          type: 'string',
          required: false,
          description:
            'Up to four known digits to append before transposition or remove afterwards',
        },
      ],
    }
  }

  encode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    const indicator = digitGroup(options.indicator, 'indicator')
    const keys = derive(options, indicator)
    const digits = transpose(substitute(text, keys) + nullDigits(options.nulls), keys)
    const at = indicatorOffset(digits.length, String(options.date))
    return {
      text: digits.slice(0, at) + indicator + digits.slice(at),
      cipher: 'vic',
      operation: 'encode',
      options: { ...options, keys },
    }
  }

  decode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    const digits = text.replaceAll(/\s/g, '')
    if (digits.length < 5 || /\D/.test(digits))
      throw new CipherError('VIC needs at least five digits and only whitespace between them')
    const at = indicatorOffset(digits.length - 5, digitGroup(options.date, 'date'))
    const indicator = digits.slice(at, at + 5)
    const keys = derive(options, indicator)
    const rows = untranspose(digits.slice(0, at) + digits.slice(at + 5), keys)
    const nulls = nullDigits(options.nulls)
    const end = rows.endsWith(nulls) ? rows.length - nulls.length : rows.length
    return {
      text: readBoard(rows.slice(0, end), keys),
      cipher: 'vic',
      operation: 'decode',
      options: { ...options, indicator, keys },
    }
  }
}
