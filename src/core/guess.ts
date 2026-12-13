import { base64 } from '@agntn/encodings/base64'
import { decimal } from '@agntn/encodings/decimal'
import { hex } from '@agntn/encodings/hex'
import {
  assertLanguage,
  languageTables,
  transparentPairScore,
  type FrequencyLanguage,
} from './frequency.ts'
import { create } from './registry.ts'
import type { CipherInfo } from './types.ts'

/** How far a guess can be trusted. Statistics on few letters never come back `high`. */
export type GuessConfidence = 'high' | 'medium' | 'low'

/** One family the text may come from, with the ciphers of this package to try. */
export interface FamilyCandidate {
  /** `info().family` of the ciphers, each family once, in the order of `ciphers`. */
  readonly families: readonly CipherInfo['family'][]
  /** Built-in ciphers to try, the likeliest first. */
  readonly ciphers: readonly string[]
  readonly confidence: GuessConfidence
  /** What in the text points here. */
  readonly signal: string
  /** Options that decode the text with the first of `ciphers`, when the guess found them. */
  readonly options?: Readonly<Record<string, number>>
  /** Options the first of `ciphers` needs and the guess can't find. */
  readonly needs?: readonly string[]
}

/** An encoding the text reads in, UTF-8 behind hex and base64. No cipher here opens it. */
export interface EncodingGuess {
  /** Codec of `@agntn/encodings` that decodes the text. Its `decimal` stops at 255. */
  readonly name: 'decimal' | 'hex' | 'base64'
  /** What the text decodes to. */
  readonly text: string
  /** What in the text points here. */
  readonly signal: string
}

/** Ranked family candidates for one text. */
export interface FamilyGuess {
  /** Characters other than whitespace. */
  readonly length: number
  /** A-Z letters, the ones the statistics read. */
  readonly letters: number
  readonly language: FrequencyLanguage
  /** Index of coincidence of the letters, absent below two or when the layout alone decides. */
  readonly ic?: number
  /** Index of coincidence of plaintext in `language`. */
  readonly referenceIc: number
  /** Set when the text decodes to readable text. Every candidate is `low` once the letters fit. */
  readonly encoding?: EncodingGuess
  /** Most likely first, empty when nothing in the text points anywhere. */
  readonly candidates: readonly FamilyCandidate[]
}

/** Index of coincidence of letters drawn uniformly from A-Z. */
const RANDOM_IC = 1 / 26

/** A `fitGap` above this reads as the language: moved letters, not replaced ones. */
const READS_LIKE_LANGUAGE = -0.35

/** Where `lift` splits one alphabet from several, measured at 100 letters. */
const ONE_ALPHABET = 0.65

/** One of 311 keys fits by chance, so a found key needs a closer fit and a lead. */
const KEY_READS = -0.25
const KEY_LEAD = 0.1

/** Below this fraction the text is as flat as random letters: rotor and long running keys. */
const FLAT = 0.2

/** Pairs show above `-TRANSPARENT / √letters`, as a four-square's do about one time in eight. */
const TRANSPARENT = 0.6

/** Fewest character codes that can spell a word worth naming. */
const MIN_CODES = 4

/** Share of letters and spaces that decoded codes need before their letters get counted. */
const MOSTLY_WORDS = 0.7

/** Fewest letters the statistics read at all. */
const MIN_LETTERS = 10

/** Affine multipliers coprime with 26 and their inverses modulo 26. */
const AFFINE_INVERSES: ReadonlyArray<readonly [a: number, inverse: number]> = [
  [1, 1],
  [3, 9],
  [5, 21],
  [7, 15],
  [9, 3],
  [11, 19],
  [15, 7],
  [17, 23],
  [19, 11],
  [21, 5],
  [23, 17],
  [25, 25],
]

const MONOALPHABETIC = ['caesar', 'atbash', 'affine'] as const
const POLYALPHABETIC = [
  'vigenere',
  'gronsfeld',
  'beaufort',
  'porta',
  'autokey',
  'running-key',
  'trithemius',
  'alberti',
  'quagmire-1',
  'quagmire-2',
  'quagmire-3',
  'quagmire-4',
  'chaocipher',
] as const
const BLOCK_16 = [
  'aes',
  'aes-cbc',
  'aes-lrw',
  'rijndael',
  'serpent',
  'mars',
  'lucifer',
  'camellia',
  'aria',
  'sm4',
] as const
const BLOCK_8 = [
  'des',
  'desx',
  'triple-des',
  'triple-des-cbc',
  'blowfish',
  'idea',
  'cast5',
] as const
const STREAM = [
  'aes-ctr',
  'aes-cfb',
  'aes-ofb',
  'rc4',
  'xor',
  'rabbit',
  'salsa20',
  'xsalsa20',
  'chacha20',
  'xchacha20',
  'aes-ccm',
  'chacha20-poly1305',
  'aes-ocb',
  'aes-xts',
  'aes-cbc-mac',
] as const

/**
 * One confidence lower, `low` staying `low`.
 *
 * @param confidence - Confidence to lower.
 * @returns {GuessConfidence} The level below.
 */
function lower(confidence: GuessConfidence): GuessConfidence {
  return confidence === 'high' ? 'medium' : 'low'
}

/**
 * Confidence of a guess that rests on letter statistics, from how many letters there are.
 *
 * @param letters - A-Z letters in the text.
 * @param high - Fewest letters for `high`.
 * @param medium - Fewest letters for `medium`.
 * @returns {GuessConfidence} The confidence.
 */
function byLetters(letters: number, high: number, medium: number): GuessConfidence {
  if (letters >= high) return 'high'
  return letters >= medium ? 'medium' : 'low'
}

/**
 * Confidence of a layout rule, from how many symbols show the layout.
 *
 * @param symbols - The text without whitespace.
 * @param fits - Whether the count fits the layout, such as an even number of pair digits.
 * @returns {GuessConfidence} `low` below four symbols, at most `medium` below ten.
 */
function byLayout(symbols: string, fits = true): GuessConfidence {
  if (symbols.length < 4) return 'low'
  return symbols.length < 10 || !fits ? 'medium' : 'high'
}

/**
 * A candidate with the families its ciphers report through `info()`.
 *
 * @param ciphers - Built-in cipher names, the likeliest first.
 * @param confidence - How far the guess can be trusted.
 * @param details - What points here and any known or missing cipher options.
 * @returns {FamilyCandidate} The candidate.
 */
function candidate(
  ciphers: readonly string[],
  confidence: GuessConfidence,
  details: Pick<FamilyCandidate, 'signal' | 'options' | 'needs'>,
): FamilyCandidate {
  const families = [...new Set(ciphers.map((name) => create(name).info().family))]
  return { families, ciphers, confidence, ...details }
}

/** One text as the rules read it. */
interface Reading {
  readonly text: string
  /** The text without whitespace. */
  readonly symbols: string
  readonly language: FrequencyLanguage
  /** Count of each letter A to Z, case folded. */
  readonly counts: readonly number[]
  readonly letters: number
  /** Index of coincidence, `NaN` below two letters. */
  readonly ic: number
  /** Where `ic` sits from uniform random (0) to the language (1). */
  readonly lift: number
  /** `fitGap` of the letters as they stand. */
  readonly gap: number
}

/**
 * Count each letter A to Z, case folded. Anything else is skipped.
 *
 * @param text - Text to count.
 * @returns {{ counts: number[]; letters: number }} 26 counts and their sum.
 */
function letterCounts(text: string): { counts: number[]; letters: number } {
  const counts = Array.from<number>({ length: 26 }).fill(0)
  let letters = 0
  for (const [letter] of text.matchAll(/[A-Za-z]/g)) {
    counts[letter.toUpperCase().codePointAt(0)! - 65]!++
    letters++
  }
  return { counts, letters }
}

/**
 * How far the letters' `fit` falls below what plaintext in the language scores on average.
 *
 * @param counts - Count of each letter A to Z.
 * @param letters - Sum of `counts`, at least one.
 * @param language - Language the plaintext reads in.
 * @returns {number} Near zero for the language, around -1 for scrambled letters.
 */
function fitGap(counts: readonly number[], letters: number, language: FrequencyLanguage): number {
  const { letterLogs, fit } = languageTables(language)
  let score = 0
  counts.forEach((count, code) => {
    score += count * letterLogs.get(String.fromCodePoint(65 + code))!
  })
  return score / letters - fit
}

/**
 * Read a text once for every rule.
 *
 * @param text - Ciphertext.
 * @param language - Language the plaintext reads in.
 * @returns {Reading} The letter statistics and the text without whitespace.
 */
function read(text: string, language: FrequencyLanguage): Reading {
  const { counts, letters } = letterCounts(text)
  let pairs = 0
  for (const count of counts) pairs += count * (count - 1)
  const ic = letters < 2 ? Number.NaN : pairs / (letters * (letters - 1))
  return {
    text,
    symbols: text.replaceAll(/\s/g, ''),
    language,
    counts,
    letters,
    ic,
    lift: (ic - RANDOM_IC) / (languageTables(language).ic - RANDOM_IC),
    gap: letters === 0 ? Number.NaN : fitGap(counts, letters, language),
  }
}

/**
 * Morse: dots and dashes with spaces and slashes between them.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Morse, or nothing.
 */
function morse(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text, symbols } = reading
  if (!/^[.\-/\s]+$/.test(text) || !/[.-]/.test(text)) return []
  return [
    candidate(['morse'], byLayout(symbols), { signal: 'Only dots, dashes, spaces and slashes.' }),
  ]
}

/**
 * Polybius and tap code: digits 1 to 5, told apart by how they are spaced.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Both ciphers, the one the spacing fits first, or nothing.
 */
function gridDigits(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text, symbols } = reading
  if (!/^[1-5\s]+$/.test(text) || symbols.length === 0) return []
  const tokens = text.trim().split(/\s+/)
  if (tokens.every((token) => token.length === 2)) {
    const signal = 'Digits 1 to 5 in pairs, one grid cell each.'
    return [candidate(['polybius'], byLayout(symbols), { signal })]
  }
  if (tokens.every((token) => token.length === 1)) {
    const even = tokens.length % 2 === 0
    return [
      candidate(['tap-code'], byLayout(symbols, even), {
        signal: `Single digits 1 to 5${even ? ', a row and a column per letter' : ', an odd count'}.`,
      }),
      candidate(['polybius'], 'low', {
        signal: 'Digits 1 to 5, and polybius reads them in pairs too.',
      }),
    ]
  }
  return [
    candidate(['polybius'], lower(byLayout(symbols)), {
      signal: 'Digits 1 to 5 not split in pairs. Polybius wants them spaced as pairs.',
    }),
    candidate(['tap-code'], 'low', {
      signal: 'Digits 1 to 5, and tap-code wants them spaced one by one.',
    }),
  ]
}

/**
 * Polybius wider than 5×5: digit pairs with a 6 or above.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} A1Z26 or Nihilist where the numbers fit, then Polybius, or nothing.
 */
function widerSquare(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text, symbols } = reading
  if (!/^(?:[1-9]{2}\s+)*[1-9]{2}$/.test(text.trim())) return []
  const side = [9, 8, 7, 6].find((digit) => symbols.includes(String(digit)))
  if (side === undefined) return []
  const letters = alphabetNumbers(reading)
  const others = letters.length > 0 ? letters : nihilist(reading)
  const size = side === 9 ? 'a 9×9 square' : `a square ${side}×${side} or wider`
  const rival =
    others.length > 0
      ? `These numbers fit ${others[0]!.ciphers[0]} too`
      : 'Character codes pair up the same way'
  return [
    ...others,
    candidate(['polybius'], others.length > 0 ? 'low' : lower(byLayout(symbols)), {
      signal: `Digit pairs with a ${side}, so ${size}. Polybius reads it with the alphabet that filled it. ${rival}.`,
      needs: ['alphabet'],
    }),
  ]
}

/**
 * ADFGVX: only its six letters, with or without the transposition.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} ADFGVX, or nothing.
 */
function adfgvx(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols } = reading
  const letters = symbols.toUpperCase()
  if (!/^[ADFGVX]+$/.test(letters) || new Set(letters).size < 3) return []
  const even = letters.length % 2 === 0
  return [
    candidate(['adfgvx'], byLayout(symbols, even), {
      signal: `Only the letters A, D, F, G, V and X${even ? '' : ', an odd count'}.`,
    }),
  ]
}

/**
 * Bacon: two letters, five per plaintext letter.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Bacon, or nothing.
 */
function bacon(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols } = reading
  const letters = symbols.toUpperCase()
  const alphabet = [...new Set(letters)].sort()
  if (!/^[A-Z]{5,}$/.test(letters) || alphabet.length !== 2) return []
  const whole = letters.length % 5 === 0
  const ab = alphabet.join('') === 'AB'
  let confidence: GuessConfidence = whole ? 'high' : 'medium'
  if (letters.length < 10) confidence = 'low'
  return [
    candidate(['bacon'], ab ? confidence : lower(confidence), {
      signal: `Two letters only, ${alphabet.join(' and ')}, ${whole ? 'in whole groups of five' : 'not a multiple of five'}${ab ? '' : ', and bacon reads only A and B'}.`,
    }),
  ]
}

/**
 * An armored OpenPGP message, what `gpg --symmetric --armor` and `gpg --encrypt --armor` write.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} `openpgp`, or nothing.
 */
function armored(reading: Readonly<Reading>): FamilyCandidate[] {
  if (!reading.text.includes('-----BEGIN PGP MESSAGE-----')) return []
  const signal =
    'An armored OpenPGP message. openpgp opens it with a passphrase, not with a private key.'
  return [candidate(['openpgp'], 'high', { signal })]
}

/**
 * A ZIP archive in hex or base64: its first local header starts with `PK` and bytes 3 and 4.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} `zipcrypto`, or nothing.
 */
function zipArchive(reading: Readonly<Reading>): FamilyCandidate[] {
  if (!/^(?:504[Bb]0304(?:[\dA-Fa-f]{2})+|UEsDB[A-Za-z0-9+/]*={0,2})$/.test(reading.symbols))
    return []
  const signal =
    'A ZIP archive, hex or base64 of a PK local header. zipcrypto opens what zip -e encrypted, with the password or the three keys bkcrack recovers.'
  return [candidate(['zipcrypto'], 'high', { signal })]
}

/**
 * The OpenSSL envelope CryptoJS writes: base64 of `Salted__` and a salt.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} `aes-passphrase`, or nothing.
 */
function salted(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols } = reading
  if (!/^U2FsdGVkX1[A-Za-z0-9+/]*={0,2}$/.test(symbols)) return []
  const signal = 'Base64 opening with U2FsdGVkX1, the Salted__ header of OpenSSL and CryptoJS.'
  return [candidate(['aes-passphrase'], 'high', { signal })]
}

/**
 * Block and stream ciphers by the block lengths a count of hex digits divides.
 *
 * @param digits - Hex digits, an even number.
 * @returns {FamilyCandidate[]} The ciphers whose blocks fit first.
 */
function byBlockLength(digits: number): FamilyCandidate[] {
  const found: FamilyCandidate[] = []
  if (digits % 32 === 0) {
    found.push(
      candidate(BLOCK_16, 'high', { signal: `${digits} hex digits, whole 16-byte blocks.` }),
      candidate(BLOCK_8, 'medium', { signal: `${digits} hex digits, whole 8-byte blocks too.` }),
    )
  } else if (digits % 16 === 0) {
    found.push(candidate(BLOCK_8, 'high', { signal: `${digits} hex digits, whole 8-byte blocks.` }))
  }
  const blocks = digits % 16 === 0
  found.push(
    candidate(STREAM, blocks ? 'low' : 'high', {
      signal: `${digits} hex digits${blocks ? '' : ', no whole number of blocks'}: a stream cipher or a block cipher in a stream mode.`,
    }),
  )
  return found
}

/**
 * Hex bytes. Without a letter from a to f they may as well be a plain number, so only `low`.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Block and stream ciphers, or nothing.
 */
function hexBytes(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols } = reading
  if (!/^[\da-f]{8,}$/i.test(symbols) || symbols.length % 2 !== 0) return []
  const found = byBlockLength(symbols.length)
  if (/[a-f]/i.test(symbols)) return found
  return found.map((each) => ({
    ...each,
    confidence: 'low',
    signal: `${each.signal} Only decimal digits, though, so maybe just a number.`,
  }))
}

/**
 * A1Z26: numbers 1 to 26 with something between them, which tells them from hex and plain numbers.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} A1Z26, and Nihilist too when every number is 22 to 26, or nothing.
 */
function alphabetNumbers(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text, symbols } = reading
  if (!/^[\d\s\-.,:;/|]+$/.test(text)) return []
  const numbers = text.match(/\d+/g) ?? []
  if (numbers.length < 2 || numbers.some((token) => Number(token) < 1 || Number(token) > 26)) {
    return []
  }
  const separator = mostCommon(text.trim().split(/\d+/).slice(1, -1))
  const signal =
    separator === '-' || separator.length > 10
      ? 'Numbers 1 to 26, one letter each.'
      : `Numbers 1 to 26, one letter each, mostly split by ${JSON.stringify(separator)}: pass that as separator to join the words.`
  return [candidate(['a1z26'], byLayout(symbols), { signal }), ...nihilist(reading)]
}

/**
 * Nihilist: two square cells added up, so 22 to 110 and never ending in 1.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Nihilist, at most `medium`: character codes can look alike.
 */
function nihilist(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text } = reading
  if (!/^[\d\s,]+$/.test(text)) return []
  const numbers = (text.match(/\d+/g) ?? []).map(Number)
  if (
    numbers.length < 2 ||
    numbers.some((value) => value < 22 || value > 110 || value % 10 === 1)
  ) {
    return []
  }
  return [
    candidate(['nihilist'], numbers.length >= 10 ? 'medium' : 'low', {
      signal: `${numbers.length} numbers from 22 to 110 and none ending in 1, as two square cells added together give.`,
    }),
  ]
}

/**
 * The value that occurs most often, the first one seen on a tie.
 *
 * @param values - Values to count, at least one.
 * @returns {string} The most frequent value.
 */
function mostCommon(values: readonly string[]): string {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best = values[0]!
  for (const [value, count] of counts) if (count > counts.get(best)!) best = value
  return best
}

/** Layout rules in order. The first that answers decides, so Bacon's A and B never read as hex. */
const LAYOUTS = [
  armored,
  zipArchive,
  morse,
  gridDigits,
  widerSquare,
  adfgvx,
  bacon,
  salted,
  alphabetNumbers,
  nihilist,
  hexBytes,
] as const

/**
 * ROT47: punctuation where letters belong, and letters that fit the language once shifted back.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} ROT47, or nothing.
 */
function rot47(reading: Readonly<Reading>): FamilyCandidate[] {
  const { text, symbols, language } = reading
  const punctuation = symbols.replaceAll(/[\dA-Za-z]/g, '').length
  if (punctuation === 0 || punctuation < symbols.length / 10) return []
  const { counts, letters } = letterCounts(create('rot47').decode(text).text)
  if (letters < MIN_LETTERS || fitGap(counts, letters, language) <= READS_LIKE_LANGUAGE) return []
  return [
    candidate(['rot47'], byLetters(letters, 100, 30), {
      signal: `Punctuation in place of letters, and ROT47 turns it into letters that fit ${language}.`,
    }),
  ]
}

/** An affine key with how well its decoding fits the language. */
interface AffineKey {
  readonly a: number
  readonly b: number
  /** `fitGap` of the decoding. */
  readonly gap: number
  /** How far `gap` leads the next best key's. */
  readonly lead: number
}

/**
 * The affine key, Caesar and Atbash included, whose decoding reads most like the language.
 *
 * @param reading - The text.
 * @returns {AffineKey} The key, its `fitGap`, and how far that gap leads the next best key's.
 */
function bestAffine(reading: Readonly<Reading>): AffineKey {
  const { counts, letters, language } = reading
  let best = { a: 1, b: 1, gap: -Infinity }
  let next = -Infinity
  for (const [a, inverse] of AFFINE_INVERSES) {
    for (let b = a === 1 ? 1 : 0; b < 26; b++) {
      const decoded = Array.from<number>({ length: 26 }).fill(0)
      counts.forEach((count, code) => {
        decoded[(inverse * (code - b + 26)) % 26]! += count
      })
      const gap = fitGap(decoded, letters, language)
      next = Math.max(next, Math.min(gap, best.gap))
      if (gap > best.gap) best = { a, b, gap }
    }
  }
  return { ...best, lead: best.gap - next }
}

/**
 * Caesar, Atbash or affine with the key that reads, when one alphabet throughout and a key fits.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} The cipher with its key, or nothing.
 */
function keyThatReads(reading: Readonly<Reading>): FamilyCandidate[] {
  const { ic, letters, language, lift, gap } = reading
  if (gap > READS_LIKE_LANGUAGE || lift < ONE_ALPHABET) return []
  const { a, b, gap: keyGap, lead } = bestAffine(reading)
  if (keyGap <= KEY_READS || lead < KEY_LEAD) return []
  let named: { name: string; label: string; options?: Record<string, number> } = {
    name: 'affine',
    label: `affine a=${a} b=${b}`,
    options: { a, b },
  }
  if (a === 1)
    named = {
      name: 'caesar',
      label: `Caesar shift ${b}${b === 13 ? ' (ROT13)' : ''}`,
      options: { shift: b },
    }
  if (a === 25 && b === 25) named = { name: 'atbash', label: 'Atbash' }
  const { name, label, ...details } = named
  return [
    candidate(
      [name, ...MONOALPHABETIC.filter((other) => other !== name)],
      byLetters(letters, 100, 30),
      {
        signal: `IoC ${ic.toFixed(4)} is close to ${language} plaintext, one alphabet throughout, and ${label} makes the letters fit ${language}.`,
        ...details,
      },
    ),
  ]
}

/**
 * Playfair, four-square, two-square and bifid: no J in the squares, only Playfair never doubles.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Any of the four, or nothing.
 */
function square(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols, letters, lift } = reading
  if (!/^[A-IK-Za-ik-z]{20,}$/.test(symbols)) return []
  const doubled = /^(?:..)*?(.)\1/.test(symbols.toUpperCase())
  const several = lift < ONE_ALPHABET
  const pairs = several ? byLetters(letters, 200, 60) : lower(byLetters(letters, 200, 60))
  const even = letters % 2 === 0
  const stirred = bifid(letters, doubled, several)
  const playfair = candidate(['playfair'], pairs, {
    signal: `${letters} letters, an even count with no J and no pair of the same letter twice.`,
  })
  return [
    ...(even && !doubled ? [playfair] : []),
    ...(stirred === undefined ? [] : [stirred]),
    ...(even
      ? keyedPairs(
          reading,
          fourSquare(letters, doubled ? stirred?.confidence : lower(pairs), pairs),
        )
      : []),
  ]
}

/**
 * Four-square and two-square, two-square first and as sure only when its pairs show through.
 *
 * @param reading - The text.
 * @param four - The four-square candidate.
 * @returns {FamilyCandidate[]} Both, in that order.
 */
function keyedPairs(
  reading: Readonly<Reading>,
  four: Readonly<FamilyCandidate>,
): FamilyCandidate[] {
  const { letters, language } = reading
  const through = showThrough(reading)
  if (through === 'unread' || through === 'hidden') {
    const why =
      through === 'unread'
        ? `no ${language} pair table to spot them`
        : `too few pairs here read as ${language} to say so`
    const signal = `${letters} letters, an even count with no J. A two-square lets about one pair in five through, but ${why}.`
    return [four, candidate(['two-square'], lower(four.confidence), { signal })]
  }
  const order = through === 'horizontal' ? 'back to front' : 'as they stand'
  const signal = `${letters} letters, an even count with no J, and more pairs read as ${language} ${order} than another digraph cipher leaves: a ${through} two-square lets one in five through.`
  return [candidate(['two-square'], four.confidence, { signal }), four]
}

/**
 * Whether pairs show through, straight under stacked squares or reversed side by side.
 *
 * @param reading - The text.
 * @returns {'vertical' | 'horizontal' | 'hidden' | 'unread'} The layout, or why none shows.
 */
function showThrough(reading: Readonly<Reading>): 'vertical' | 'horizontal' | 'hidden' | 'unread' {
  const { text, language, letters } = reading
  const straight = transparentPairScore(text, language, false)
  const reversed = transparentPairScore(text, language, true)
  if (straight === undefined || reversed === undefined) return 'unread'
  if (Math.max(straight, reversed) <= -TRANSPARENT / Math.sqrt(letters)) return 'hidden'
  return straight >= reversed ? 'vertical' : 'horizontal'
}

/**
 * Four-square: no J and an even count; a doubled pair rules Playfair out but not bifid.
 *
 * @param letters - A-Z letters in the text.
 * @param confidence - Bifid's when a pair doubles, so the two never swap places; one below Playfair's otherwise.
 * @param fallback - Playfair's, for a doubled pair too short for bifid.
 * @returns {FamilyCandidate} Four-square.
 */
function fourSquare(
  letters: number,
  confidence: GuessConfidence | undefined,
  fallback: GuessConfidence,
): FamilyCandidate {
  return candidate(['four-square'], confidence ?? fallback, {
    signal: `${letters} letters, an even count with no J, read in pairs across two keyed squares.`,
  })
}

/**
 * Bifid: no J, from 40 letters, and less sure without a doubled pair, which a Playfair text lacks too.
 *
 * @param letters - A-Z letters in the text.
 * @param doubled - Whether a pair holds the same letter twice.
 * @param several - Whether the counts are flatter than one alphabet's.
 * @returns {FamilyCandidate | undefined} Bifid, or nothing under 40 letters.
 */
function bifid(letters: number, doubled: boolean, several: boolean): FamilyCandidate | undefined {
  if (letters < 40) return undefined
  let confidence = byLetters(letters, 300, 100)
  if (!doubled) confidence = lower(confidence)
  return candidate(['bifid'], several ? confidence : 'low', {
    signal: `No J in ${letters} letters, as a 5×5 square leaves it${several ? ', while several alphabets would use it' : ''}.`,
  })
}

/**
 * Hill: letters only, whole blocks of 2 or 3, flat, and a J no 5×5 square would give.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} Hill, at most `medium`, since a Vigenère without spaces looks alike.
 */
function hill(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols, letters, lift } = reading
  if (!/^[A-Za-z]{20,}$/.test(symbols) || !/j/i.test(symbols) || lift >= ONE_ALPHABET) return []
  const blocks = [2, 3].filter((size) => letters % size === 0)
  if (blocks.length === 0) return []
  return [
    candidate(['hill'], lower(byLetters(letters, 200, 60)), {
      signal: `${letters} letters with no spaces, whole blocks of ${blocks.join(' or ')}, flat counts and a J, as a Hill matrix leaves them.`,
    }),
  ]
}

/**
 * The monoalphabetic ciphers when no key reads, a mixed alphabet first when the IoC says one.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate} Caesar, Atbash, affine and substitution.
 */
function oneAlphabet(reading: Readonly<Reading>): FamilyCandidate {
  const { language, letters, ic, lift } = reading
  if (lift < ONE_ALPHABET) {
    const signal = `IoC ${ic.toFixed(4)} on ${letters} letters can still come from one alphabet.`
    return candidate([...MONOALPHABETIC, 'substitution'], 'low', { signal })
  }
  return candidate(['substitution', ...MONOALPHABETIC], lower(byLetters(letters, 200, 100)), {
    signal: `IoC ${ic.toFixed(4)} is close to ${language} plaintext, one alphabet throughout, but no Caesar, Atbash or affine key makes the letters fit ${language}: a mixed alphabet, or a short text.`,
  })
}

/**
 * The polyalphabetic ciphers, and Enigma when the letters are as flat as random.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} The polyalphabetic ciphers first.
 */
function severalAlphabets(reading: Readonly<Reading>): FamilyCandidate[] {
  const { symbols, language, letters, ic, lift } = reading
  if (lift >= ONE_ALPHABET) {
    const signal = `IoC ${ic.toFixed(4)} on ${letters} letters can still come from several alphabets.`
    return [candidate(POLYALPHABETIC, 'low', { signal })]
  }
  let confidence = byLetters(letters, 200, 100)
  if (unsure(reading) || (letters >= 100 && !/j/i.test(symbols))) confidence = lower(confidence)
  const found = [
    candidate(POLYALPHABETIC, confidence, {
      signal: `IoC ${ic.toFixed(4)} sits below ${language} plaintext (~${languageTables(language).ic.toFixed(3)}) toward uniform random (~0.038), so several alphabets take turns.`,
    }),
  ]
  if (lift < FLAT) {
    const signal = `IoC ${ic.toFixed(4)} is as flat as random letters, as a rotor machine leaves it.`
    found.push(candidate(['enigma'], lower(byLetters(letters, 200, 100)), { signal }))
  }
  return found
}

/**
 * Whether the IoC could still sit on the other side of `ONE_ALPHABET`.
 *
 * @param reading - The text.
 * @returns {boolean} True below 200 letters or close to the split.
 */
function unsure(reading: Readonly<Reading>): boolean {
  const { letters, lift } = reading
  return letters < 200 || Math.abs(lift - ONE_ALPHABET) < 0.15
}

/**
 * One alphabet or several, from the IoC; moved rather than replaced, from the fit.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} The families the statistics point to, the likeliest side first.
 */
function alphabets(reading: Readonly<Reading>): FamilyCandidate[] {
  const { language, letters, lift, gap } = reading
  if (gap > READS_LIKE_LANGUAGE) {
    return [
      candidate(['rail-fence', 'columnar', 'route'], byLetters(letters, 100, 30), {
        signal: `The letters fit ${language} as they stand. Moved, not replaced, or not enciphered at all.`,
      }),
    ]
  }
  const one = [oneAlphabet(reading)]
  const several = severalAlphabets(reading)
  if (!unsure(reading)) return lift >= ONE_ALPHABET ? one : several
  return lift >= ONE_ALPHABET ? [...one, ...several] : [...several, ...one]
}

/**
 * Candidates from the letter statistics. ROT47 and a key that reads settle it alone.
 *
 * @param reading - The text.
 * @returns {FamilyCandidate[]} The candidates in rule order.
 */
function statistics(reading: Readonly<Reading>): FamilyCandidate[] {
  const shifted = rot47(reading)
  if (shifted.length > 0) return shifted
  if (reading.letters < MIN_LETTERS) return []
  const keyed = keyThatReads(reading)
  if (keyed.length > 0) return keyed
  return [...square(reading), ...hill(reading), ...alphabets(reading)]
}

/** Ciphers whose ciphertext is numbers. Hex isn't one: any even run of digits is hex. */
const WRITES_NUMBERS: readonly string[] = ['polybius', 'tap-code', 'nihilist']

/** Words in one case each, capitalised, or in a script with no case, with gaps between them. */
const WORDS =
  /^(?:\p{Lu}?\p{Ll}+|\p{Lu}+|\p{Lo}+)(?:[ \t,.!?'\r\n-]+(?:\p{Lu}?\p{Ll}+|\p{Lu}+|\p{Lo}+))*[.!?]?[\r\n]*$/u

/** Text worth reading: ASCII that prints, tabs, line breaks, and letters of any script. */
const READABLE = /^[\t\n\r -~\p{L}\p{M}]+$/u

/** A character ASCII doesn't have. */
const PAST_ASCII = /[\u0080-\u{10FFFF}]/u

/** What lets decoded bytes pass for text, the hardest to fake first. */
const PROOFS = ['letters', 'words', 'plain'] as const
type Proof = (typeof PROOFS)[number]

/** Who has the text: a cipher that writes numbers, another layout, or nobody yet. */
type Claim = 'numbers' | 'layout' | 'open'

/** Letters in one case or digits alone, which base64 of text rarely is. */
const ONE_CASE = /^(?:[A-Z]+|[a-z]+|\d+)$/

/** Numbers with something between them. */
const SPLIT_NUMBERS = /^\d{1,7}(?:[\s,]+\d{1,7})+$/

/**
 * The proof hex and base64 take: words, or fitting letters for a text that may be something else.
 *
 * @param telling - Whether the text has what only the encoding writes.
 * @returns {Proof} The weakest proof to take.
 */
function fussy(telling: boolean): Proof {
  return telling ? 'words' : 'letters'
}

/**
 * The code points that UTF-8 bytes spell.
 *
 * @param bytes - Bytes to read.
 * @returns {number[]} One code point per character.
 * @throws {TypeError} When the bytes aren't UTF-8.
 */
function utf8Points(bytes: ArrayLike<number>): number[] {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
    Uint8Array.from(bytes),
  )
  return Array.from(text, (character) => character.codePointAt(0)!)
}

/**
 * Decimal numbers as code points, past a byte only when something splits them.
 *
 * @param text - Numbers to read.
 * @returns {Iterable<number>} One code point per number.
 * @throws {Error} When the codec refuses.
 */
function decimalPoints(text: string): Iterable<number> {
  const numbers = text
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const wider = SPLIT_NUMBERS.test(text.trim()) && numbers.some((value) => value > 255)
  return wider ? numbers : decimal.decode(text)
}

/** One encoding of `@agntn/encodings` a text may be written in. */
interface Carrier {
  readonly name: EncodingGuess['name']
  /** What the signal calls one decoded byte. */
  readonly unit: string
  /** What the signal calls one decoded character once letters past ASCII show up. */
  readonly wideUnit: string
  readonly decode: (text: string) => Iterable<number>
  /** The weakest proof it takes for a text, or nothing when a cipher has the text already. */
  readonly bar: (symbols: string, claim: Claim) => Proof | undefined
  /** The weakest proof it takes for letters past ASCII, or nothing when it won't read them. */
  readonly wideBar: (text: string) => Proof | undefined
}

/** In the order they get tried. Digits alone or letters in one case may be no encoding at all. */
const CARRIERS: readonly Carrier[] = [
  {
    name: 'decimal',
    unit: 'Every number',
    wideUnit: 'Every number, read as a code point,',
    decode: decimalPoints,
    bar: (_symbols, claim) => (claim === 'numbers' ? 'words' : 'plain'),
    wideBar: (text) => (/^\d+$/.test(text.trim()) ? undefined : 'letters'),
  },
  {
    name: 'hex',
    unit: 'Every pair of hex digits',
    wideUnit: 'Every character the hex spells in UTF-8',
    decode: (text) => utf8Points(hex.decode(text)),
    bar: (symbols, claim) => (claim === 'open' ? fussy(/[a-f]/i.test(symbols)) : undefined),
    wideBar: () => 'words',
  },
  {
    name: 'base64',
    unit: 'Every byte the base64 holds',
    wideUnit: 'Every character the base64 spells in UTF-8',
    decode: (text) => utf8Points(base64.decode(text)),
    bar: (symbols, claim) => (claim === 'open' ? fussy(!ONE_CASE.test(symbols)) : undefined),
    wideBar: () => 'words',
  },
]

/**
 * The text a carrier decodes: printable ASCII, tabs, line breaks and letters of any script.
 *
 * @param carrier - Encoding to read the text in.
 * @param text - Text to read.
 * @returns {string | undefined} The characters, or nothing when the codec or a character refuses.
 */
function textFrom(carrier: Readonly<Carrier>, text: string): string | undefined {
  let codes: number[]
  try {
    codes = [...carrier.decode(text)]
  } catch {
    return undefined
  }
  if (codes.length < MIN_CODES || codes.some((code) => code > 0x10_ff_ff)) return undefined
  const decoded = codes.map((code) => String.fromCodePoint(code)).join('')
  return READABLE.test(decoded) ? decoded : undefined
}

/**
 * Text with its accents off, so `Zażółć` counts as the base letters the tables hold.
 *
 * @param text - Decoded text.
 * @returns {string} The text in base letters, Polish ł included, which no normal form splits.
 */
function unaccented(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll('ł', 'l').replaceAll('Ł', 'L')
}

/** An encoding found in a text, and whether its letters fit the language. */
interface CodesReading {
  readonly encoding: EncodingGuess
  readonly fits: boolean
}

/**
 * Whether decoded text fits the language: ten letters or more, few symbols, a third of them plain.
 *
 * @param text - Decoded text.
 * @param language - Language the text should read in.
 * @returns {boolean} True when the letter counts fit.
 */
function fitsLanguage(text: string, language: FrequencyLanguage): boolean {
  const base = unaccented(text)
  const { counts, letters } = letterCounts(base)
  const gaps = base.split(/[ \t\r\n]/).length - 1
  return (
    letters >= MIN_LETTERS &&
    letterCounts(text).letters * 3 >= letters &&
    letters + gaps >= base.length * MOSTLY_WORDS &&
    fitGap(counts, letters, language) > READS_LIKE_LANGUAGE
  )
}

/**
 * The strongest proof that decoded text is text.
 *
 * @param text - Decoded text.
 * @param language - Language the text should read in.
 * @returns {Proof | undefined} The proof, or nothing for symbols that only happen to print.
 */
function proofOf(text: string, language: FrequencyLanguage): Proof | undefined {
  if (fitsLanguage(text, language)) return 'letters'
  const base = unaccented(text)
  if (WORDS.test(base)) return 'words'
  const plain = base.replaceAll(/[^\dA-Za-z \t\r\n]/g, '').length
  return plain < base.length * MOSTLY_WORDS ? undefined : 'plain'
}

/**
 * How a signal words its proof.
 *
 * @param proof - What the decoded text passed.
 * @param language - Language the text was read in.
 * @returns {string} The second half of the signal.
 */
function reasonFor(proof: Proof, language: FrequencyLanguage): string {
  if (proof === 'letters') return `and the letters they spell fit ${language}`
  return proof === 'words' ? 'and together they look like words' : 'mostly letters and digits'
}

/**
 * The harder of two proofs to pass.
 *
 * @param left - One proof.
 * @param right - Another.
 * @returns {Proof} The one earlier in `PROOFS`.
 */
function harder(left: Proof, right: Proof): Proof {
  return PROOFS.indexOf(left) < PROOFS.indexOf(right) ? left : right
}

/**
 * How a signal words what the carrier decoded.
 *
 * @param carrier - Encoding the text was read in.
 * @param text - Decoded text.
 * @returns {string} The first half of the signal.
 */
function whatIn(carrier: Readonly<Carrier>, text: string): string {
  const what = PAST_ASCII.test(text)
    ? `${carrier.wideUnit} is a letter or a printable ASCII code`
    : `${carrier.unit} is a printable ASCII code`
  return `${what}${text.includes('\t') ? ' or a tab' : ''}${/[\r\n]/.test(text) ? ' or a line break' : ''}`
}

/**
 * One carrier's reading of a text.
 *
 * @param carrier - Encoding to read the text in.
 * @param reading - The text.
 * @param claim - Who has the text already.
 * @returns {CodesReading | undefined} The decoded text, or nothing when it reads as no text.
 */
function readIn(
  carrier: Readonly<Carrier>,
  reading: Readonly<Reading>,
  claim: Claim,
): CodesReading | undefined {
  const { symbols, language } = reading
  const bar = carrier.bar(symbols, claim)
  const text = bar === undefined ? undefined : textFrom(carrier, reading.text)
  if (bar === undefined || text === undefined) return undefined
  const wideBar = PAST_ASCII.test(text) ? carrier.wideBar(reading.text) : bar
  const proof = proofOf(text, language)
  if (wideBar === undefined || proof === undefined) return undefined
  if (PROOFS.indexOf(proof) > PROOFS.indexOf(harder(bar, wideBar))) return undefined
  const signal = `${whatIn(carrier, text)}, ${reasonFor(proof, language)}.`
  return { encoding: { name: carrier.name, text, signal }, fits: proof === 'letters' }
}

/**
 * Text behind decimal codes, hex or base64, which the ciphers get mistaken for.
 *
 * @param reading - The text.
 * @param claim - Who has the text already.
 * @returns {CodesReading | undefined} The decoded text, or nothing when it reads as no text.
 */
function characterCodes(reading: Readonly<Reading>, claim: Claim): CodesReading | undefined {
  for (const carrier of CARRIERS) {
    const found = readIn(carrier, reading, claim)
    if (found !== undefined) return found
  }
  return undefined
}

const RANK: Readonly<Record<GuessConfidence, number>> = { high: 0, medium: 1, low: 2 }

/**
 * Candidates by confidence, rule order kept within one level.
 *
 * @param found - Candidates in rule order.
 * @returns {FamilyCandidate[]} Most likely first.
 */
function ranked(found: readonly FamilyCandidate[]): FamilyCandidate[] {
  return found
    .map((each, order) => ({ each, order }))
    .sort(
      (left, right) =>
        RANK[left.each.confidence] - RANK[right.each.confidence] || left.order - right.order,
    )
    .map(({ each }) => each)
}

/** What the rules make of a text before any encoding gets a look. */
interface Verdict {
  readonly candidates: readonly FamilyCandidate[]
  /** Whether a layout settled it, so the letter statistics have no say. */
  readonly decided: boolean
  readonly claim: Claim
}

/**
 * The candidates of the first layout that answers, or of the letter statistics.
 *
 * @param reading - The text.
 * @returns {Verdict} Hex leaves the text open: any even run of hex digits is hex.
 */
function verdict(reading: Readonly<Reading>): Verdict {
  for (const rule of LAYOUTS) {
    const candidates = ranked(rule(reading))
    if (candidates.length === 0) continue
    const numbers = candidates.some(({ ciphers }) => WRITES_NUMBERS.includes(ciphers[0]!))
    const claim = numbers ? 'numbers' : 'layout'
    return { candidates, decided: true, claim: rule === hexBytes ? 'open' : claim }
  }
  return { candidates: ranked(statistics(reading)), decided: false, claim: 'open' }
}

/**
 * The candidates, and the encoding ahead of them when the text decodes to any text.
 *
 * @param candidates - Ranked candidates.
 * @param codes - The encoding the text reads in, when it reads in one.
 * @returns {Pick<FamilyGuess, 'encoding' | 'candidates'>} All `low` once the letters fit.
 */
function besideCodes(
  candidates: readonly FamilyCandidate[],
  codes: Readonly<CodesReading> | undefined,
): Pick<FamilyGuess, 'encoding' | 'candidates'> {
  if (codes === undefined) return { candidates }
  const { encoding, fits } = codes
  if (!fits) return { encoding, candidates }
  return { encoding, candidates: candidates.map((found) => ({ ...found, confidence: 'low' })) }
}

/**
 * Rank the cipher families a text may come from, with the built-in ciphers to try next.
 *
 * @param text - Ciphertext.
 * @param language - Language the plaintext reads in.
 * @returns {FamilyGuess} The candidates, most likely first, and the statistics behind them.
 * @throws {InvalidOptionError} For a language without a table.
 */
export function guessFamily(text: string, language: FrequencyLanguage = 'en'): FamilyGuess {
  assertLanguage(language)
  const reading = read(text, language)
  const { candidates, decided, claim } = verdict(reading)
  return {
    length: reading.symbols.length,
    letters: reading.letters,
    language,
    ...(decided || reading.letters < 2 ? {} : { ic: reading.ic }),
    referenceIc: languageTables(language).ic,
    ...besideCodes(candidates, characterCodes(reading, claim)),
  }
}
