import type * as CiphersModule from './index.ts'
import {
  MAX_ALIGNMENT_CELLS,
  alignmentCompares,
  alignmentOperations,
  alignmentTokens,
  type AlignmentCompare,
  type AlignmentOperation,
  type AlignmentTokens,
} from './core/alignment-options.ts'
import { cipherCategories } from './core/ciphers.ts'
import {
  DEFAULT_COLUMNAR_KEY_LENGTH,
  DEFAULT_HOMOPHONIC_SEED,
  DEFAULT_HOMOPHONIC_STARTS,
  DEFAULT_KEY_CANDIDATES,
  MAX_COLUMNAR_KEY_LENGTH,
  MAX_KEY_CANDIDATES,
  MAX_SEED,
  MAX_SYMBOL_WIDTH,
  keyRecoveryCiphers,
  periodicKeyRecoveryCiphers,
  type KeyRecoveryCipher,
} from './core/recover-options.ts'
import {
  MAX_ZERO_WIDTH_DIGITS,
  zeroWidthSchemes,
  zeroWidthUnits,
  type ZeroWidthScheme,
  type ZeroWidthSchemeName,
  type ZeroWidthUnit,
} from './core/zero-width-options.ts'
import {
  MAX_BITS_PER_LINE,
  SENTENCE_BOUNDARIES,
  whitespaceChannels,
  whitespaceOrders,
  whitespaceSymbols,
  whitespaceUnmapped,
  type WhitespaceChannel,
  type WhitespaceOrder,
  type WhitespaceUnmapped,
} from './core/whitespace-options.ts'

export {
  MAX_ALIGNMENT_CELLS,
  alignmentCompares,
  alignmentOperations,
  alignmentTokens,
  DEFAULT_COLUMNAR_KEY_LENGTH,
  DEFAULT_HOMOPHONIC_SEED,
  DEFAULT_HOMOPHONIC_STARTS,
  DEFAULT_KEY_CANDIDATES,
  MAX_COLUMNAR_KEY_LENGTH,
  MAX_KEY_CANDIDATES,
  MAX_SEED,
  MAX_SYMBOL_WIDTH,
  MAX_ZERO_WIDTH_DIGITS,
  cipherCategories,
  keyRecoveryCiphers,
  periodicKeyRecoveryCiphers,
  zeroWidthSchemes,
  zeroWidthUnits,
  MAX_BITS_PER_LINE,
  SENTENCE_BOUNDARIES,
  whitespaceChannels,
  whitespaceOrders,
  whitespaceUnmapped,
}

type CiphersLibrary = Pick<
  typeof CiphersModule,
  'analyzeFrequency' | 'ciphers' | 'create' | 'resolveCipher'
>

export type CipherToolParams = {
  cipher: string
  text: string
  shift?: number
  key?: string
  secondKey?: string
  transposition?: string
  square?: string
  rotation?: 'left' | 'right'
  omit?: 'j' | 'q'
  orientation?: 'vertical' | 'horizontal'
  indicator?: string
  indicatorUnder?: string
  iv?: string
  tweak?: string
  nonce?: string
  aad?: string
  counter?: number
  rails?: number
  step?: number
  width?: number
  corner?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  path?: 'spiral-clockwise' | 'spiral-counterclockwise' | 'snake-rows' | 'snake-columns' | 'columns'
  a?: number
  b?: number
  period?: number
  letters?: number
  lowercase?: string
  segment?: number
  blockSize?: number
  endian?: 'big' | 'little'
  bytes?: 'text' | 'hex'
  blanks?: string
  symbol?: string
  alphabet?: string
  separator?: string
  zero?: string
  book?: string
  address?: (typeof BOOK_ADDRESSES)[number]
  pick?: 'word' | 'letter'
  start?: number
  tagLength?: number
  digest?:
    | 'md5'
    | 'sha1'
    | 'ripemd160'
    | 'sha224'
    | 'sha256'
    | 'sha384'
    | 'sha512'
    | 'sha3-256'
    | 'sha3-512'
  algorithm?:
    | 'idea'
    | '3des'
    | 'cast5'
    | 'blowfish'
    | 'aes128'
    | 'aes192'
    | 'aes256'
    | 'camellia128'
    | 'camellia192'
    | 'camellia256'
  count?: number
  keys?: string
  entry?: string
  method?: 'stored' | 'deflate'
  keyLength?: number
  iterations?: number
  salt?: string
  preserveCase?: boolean
  stripNonAlpha?: boolean
  positions?: string
  rings?: string
  plugboard?: string
}

export type CipherToolResult = {
  content: Array<{ type: 'text'; text: string }>
  details?: Record<string, unknown>
}

/** Bound model-controlled work and returned context; Caesar brute force expands input 25×. */
export const MAX_TRANSFORM_TEXT_LENGTH = 10_000
export const MAX_BRUTE_TEXT_LENGTH = 2_000
export const MAX_FREQUENCY_TEXT_LENGTH = 100_000
export const MAX_KEY_LENGTH = 1_000
/** Address forms of the book cipher, kept here so the schema loads without the library. */
export const BOOK_ADDRESSES = [
  'word',
  'line-word',
  'page-line-word',
  'letter',
  'line-letter',
  'page-line-letter',
  'line-word-letter',
  'page-line-word-letter',
] as const

/** Longest book the book cipher takes from a tool call, a long novel. */
export const MAX_BOOK_LENGTH = 1_000_000
/** Longest key length `ciphers_period_estimate` tries. */
export const MAX_PERIOD = 100
/** Most starts `ciphers_key_recover` runs. */
export const MAX_HOMOPHONIC_STARTS = 32
/** Key lengths the period estimate prints, most likely first. */
export const PERIOD_LINES = 10
/** Kasiski factors the period estimate prints. */
export const KASISKI_FACTORS = 5
/** Ciphertexts one crib drag takes; each one is checked at every place. */
export const MAX_CRIB_CIPHERTEXTS = 16
/** Hex digits per ciphertext of a crib drag, 2048 bytes. */
export const MAX_CRIB_CIPHERTEXT_DIGITS = 4_096
/** Characters per ciphertext before whitespace goes, room for a space or line break per byte. */
export const MAX_CRIB_CIPHERTEXT_LENGTH = MAX_CRIB_CIPHERTEXT_DIGITS * 2
/** Characters of a crib. */
export const MAX_CRIB_LENGTH = 100
/** Placements a crib drag carries in `known`. */
export const MAX_CRIB_KNOWN = 100
/** Characters of a known placement's text, as many as the longest ciphertext has bytes. */
export const MAX_CRIB_KNOWN_LENGTH = MAX_CRIB_CIPHERTEXT_DIGITS / 2
/** Most places a crib drag returns. */
export const MAX_CRIB_LIMIT = 50
/** Longest list of each kind a passphrase probe takes. */
export const PROBE_LIST_LIMITS = { digests: 3, keyLengths: 29, iterations: 32 } as const
/** Hex digits a probe hit shows of plaintext that is not UTF-8. */
const PROBE_HEX_PREVIEW = 32
/** Hidden text readings the ranking prints, most like the language first. */
export const HIDDEN_TEXT_LINES = 10

/**
 * Characters a brute-force line keeps below the top one. From this length on, scored against the
 * right language, the ranking put the right shift first in every sampled English, Polish
 * and Japanese text, and a line this long is still enough to see whether a lower shift reads.
 */
export const BRUTE_PREVIEW_LENGTH = 80

/** Affine multipliers coprime with 26, the only values the cipher accepts for `a`. */
export const AFFINE_MULTIPLIERS = [1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23, 25] as const

/**
 * What the model reads about the arguments only some ciphers take. The extensions never load a
 * cipher, so the registry cannot write these; the MCP test checks them against it.
 */
export const OPTION_DESCRIPTIONS = {
  category: `Cipher category to list: ${cipherCategories.join(', ')}. Omit to list every category`,
  key: 'Keyword, the cipher alphabet for substitution (26 letters, ? for one left unknown, or a keyword the rest of A-Z follows), the matrix for hill (4 or 9 symbols of its alphabet row by row, A-Z with A as 0 by default), the additive keyword for nihilist, the left (ciphertext) alphabet for chaocipher and the alphabet over the triples for fractionated-morse (26 letters, or a keyword the rest of A-Z follows), digits 0 to 9 for gronsfeld, a 10-letter keyword or the digits 0 to 9 in any order for tridigital, a passage with at least one letter per letter of the text for running-key, the passphrase for aes-passphrase and openpgp (any text), or a hex key: 32, 48 or 64 digits for aes, aes-cbc, aes-cfb, aes-ofb, aes-ctr, aes-ccm, aes-ocb and aes-cbc-mac, 64, 80 or 96 for aes-lrw, 64 or 128 for aes-xts, 32, 40, 48, 56 or 64 for rijndael, 16 for des, 48 for desx, 32 or 48 for triple-des and triple-des-cbc, 8 to 112 (an even number) for blowfish, 32 for idea and lucifer, 32 to 112 in steps of 8 for mars, 32, 48 or 64 for serpent, camellia and aria, 10 to 32 (an even number) for cast5, 32 for sm4 and rabbit, 2 to 512 (an even number) for rc4, any nonzero even number for xor, 32 or 64 for salsa20, 64 for xsalsa20, chacha20, xchacha20 and chacha20-poly1305. Required by substitution, vigenere, gronsfeld, beaufort, porta, autokey, running-key, alberti, quagmire-1, quagmire-2, quagmire-3, quagmire-4, chaocipher, playfair, four-square, two-square, hill, nihilist, fractionated-morse, tridigital, columnar, aes, aes-cbc, aes-cfb, aes-ofb, aes-ctr, aes-ccm, aes-ocb, aes-lrw, aes-xts, aes-cbc-mac, aes-passphrase, rijndael, des, desx, triple-des, triple-des-cbc, blowfish, idea, lucifer, mars, serpent, cast5, camellia, aria, sm4, openpgp, rabbit, rc4, xor, salsa20, xsalsa20, chacha20, xchacha20 and chacha20-poly1305; optional for polybius, adfgvx, bifid, trifid, straddling-checkerboard (the 28 cells row by row, each letter A-Z once and two fillers such as . and /) and zipcrypto (the password, any text, which keys can stand in for)',
  secondKey:
    'Four-square, two-square, quagmire-4, chaocipher and tridigital only, and required there: keyword for the second keyed square or alphabet, the rest of A-Z after it. That is the bottom left square of four-square, where key fills the top right, the bottom or right square of two-square, where key fills the top or left, both with J as I unless omit is q, the cipher alphabet of quagmire-4, where key keys the plain one, the right (plaintext) alphabet of chaocipher, where key is the left one, and the alphabet in the tridigital block',
  transposition: 'ADFGVX only: keyword for the columnar transposition after the grid step',
  square:
    'Nihilist only: keyword for the 5×5 square, the rest of A-Z after it (default the plain square)',
  rotation:
    'Porta only: which way the N-Z half turns from table to table, left as the ACA prints it (default) or right as dCode does by default',
  omit: 'Four-square and two-square only: the letter their 5×5 squares leave out, j to fold J into I (default) or q to drop Q from squares and text, as the English Wikipedia example does',
  orientation:
    'Two-square only: vertical stacks the squares and lets a pair in one column through as it was (default), horizontal sets them side by side and lets a pair in one row through reversed, as the ACA and dCode do',
  indicator:
    'Quagmire only, and required there: the indicator keyword, written down the column under indicatorUnder; each letter sets the cipher row for one letter of the text, in turn',
  indicatorUnder:
    'Quagmire only: the plain letter the indicator keyword stands under, one letter from A to Z (default A)',
  iv: 'Initialization vector in hex. Required by AES-CBC, AES-CFB, AES-OFB and AES-CTR (32 digits, the initial counter block for AES-CTR) and triple-des-cbc (16 digits); optional for rabbit (16 digits, IV setup skipped without it). Openpgp encoding only: the random first block, 16 digits or 32 for AES and Camellia (default random). Zipcrypto encoding only: the 11 random bytes of the encryption header, 22 digits (default random)',
  endian:
    'Rabbit only: byte order of key, IV and keystream, big as in RFC 4503 and CyberChef (default) or little as in Crypto++',
  bytes:
    'Block and stream ciphers only: text for UTF-8 text on the plain side (default), or hex to read and write hex there, for bytes that are not text',
  blanks:
    'Straddling checkerboard only: the two blank digits of the top row, each of which starts a code of two digits (default 26)',
  symbol:
    'Trifid only: the 27th cell of its cube after A-Z, one character that is neither a letter A-Z nor whitespace, such as . or # (default +)',
  alphabet:
    'Hill, polybius and bifid only: the symbols in order, each once, without whitespace. Hill takes at least 2: the first is 0 and the modulus is its length, so ZABCDEFGHIJKLMNOPQRSTUVWXY puts A at 1 and 012345678 works mod 9; the key is read in it too (default A-Z). Polybius and bifid take a square number, 4 and up, 81 at most for polybius, filling the square row by row after the key, so ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 is the 6×6 (default A-Z with J as I)',
  separator:
    'A1Z26 only: text between the numbers of one word, 1 to 10 characters without digits; decoding drops it only between two numbers (default -)',
  zero: 'A1Z26 only: letter J to Z that stands for 0. Setting it switches to the single digit form, A to I for 1 to 9, where decoding turns those letters into digits',
  book: 'Book cipher only, and required there: the text to count in, whole. A form feed starts a new page, as pdftotext writes them, and a line without a word is not counted',
  address:
    'Book cipher only: what the numbers of one address count, in order. word is the place in the book (default), line-word the line and the place in it, page-line-word adds the page. The letter forms end at one letter instead: counted through the book, in its line, or in its word. Only letters and digits count',
  pick: 'Book cipher only: word for the whole word (default), letter for its first letter. A letter address gives its letter and takes no pick word',
  start:
    'Josephus counts from this position (1-based). Book numbers its first letter, word, line and page 0 or 1. Both default to 1.',
  width:
    'Route only, and required there: cells per row of the grid the text fills row by row (at least 2)',
  corner: 'Route only: corner the path starts from (default top-left)',
  path: 'Route only: path through the grid, decoding reads along it and encoding writes along it (default spiral-clockwise)',
  segment: 'AES-CFB only: bits fed back per step, 1, 8 or 128 (default 128)',
  blockSize:
    'Rijndael only: block length in bits, 128, 160, 192, 224 or 256 (default 128, which is AES)',
  tweak:
    'Up to 32 hex digits. AES-LRW: index of the first block (default 1). AES-XTS: the data unit number (default 0)',
  nonce:
    'Nonce in hex, never reused under one key. Required by AES-CCM (14 to 26 digits), AES-OCB (2 to 30), salsa20 (16), xsalsa20 and xchacha20 (48), chacha20 and chacha20-poly1305 (24)',
  aad: 'AES-CCM, AES-OCB and chacha20-poly1305 only: associated data in hex, covered by the tag but not encrypted; decoding needs the same value (default none)',
  counter:
    'Salsa20 and ChaCha only: block counter of the first 64 bytes (default 0), at most 4294967295 for chacha20 and xchacha20; decoding needs the same value',
  tagLength:
    'AES-CCM and AES-OCB only: tag length in bits, 32 to 128 in steps of 16 for AES-CCM, 64, 96 or 128 for AES-OCB (default 128); decoding needs the same value',
  digest:
    'AES-passphrase: hash for EVP_BytesToKey, md5 as in CryptoJS (default), sha256 as in openssl enc since 1.1.0, or sha1; decoding needs the same value. Openpgp encoding only: the S2K hash, md5, sha1, ripemd160, sha224, sha256, sha384, sha512, sha3-256 or sha3-512 (default sha512); decoding reads it from the message',
  algorithm:
    'Openpgp encoding only: idea, 3des, cast5, blowfish, aes128, aes192, aes256, camellia128, camellia192 or camellia256 (default aes256); decoding reads it from the message',
  count:
    'Openpgp encoding only: bytes the S2K hashes, 1024 to 65011712, rounded up to a count OpenPGP can write (default 65011712)',
  keyLength:
    'AES-passphrase only: key length in bits, 128 to 1024 in steps of 32, CryptoJS keySize times 32 (default 256); decoding needs the same value',
  iterations:
    'AES-passphrase only: hash passes per derived block, 1 to 100000, CryptoJS EvpKDF iterations (default 1); decoding needs the same value',
  keys: 'Zipcrypto only: the three internal keys in place of the password, 24 hex digits as bkcrack prints them, such as c4038591 d5ff449d d3b0c696. Decoding returns them for a password too',
  entry:
    'Zipcrypto only: the file inside the archive. Decoding opens the first encrypted one by default, encoding names its one file message.txt',
  method:
    'Zipcrypto encoding only: stored or deflate (default deflate); decoding reads it from the archive and opens bzip2 too',
  salt: 'AES-passphrase and openpgp encoding only: 16 hex digits (default random); decoding reads it from the ciphertext',
  maxPeriod: `Longest key length to try, 2 to ${MAX_PERIOD} (default 20)`,
  probeDigests: 'EVP_BytesToKey hashes to try: md5, sha1, sha256 (default all three)',
  probeKeyLengths:
    'Key lengths in bits to try, each 128 to 1024 in steps of 32, CryptoJS keySize times 32 (default 128, 192 and 256)',
  probeIterations: `Hash passes per derived block to try, each 1 to 100000, up to ${PROBE_LIST_LIMITS.iterations} counts adding up to at most 1000000 across the digests (default 1)`,
  period:
    'Block length. Required by alberti (letters before the disk rotates); optional for bifid and trifid (default 5)',
} as const

function cipherOptions(params: Readonly<CipherToolParams>): Record<string, unknown> {
  const options: Record<string, unknown> = {}
  for (const name of [
    'shift',
    'key',
    'secondKey',
    'transposition',
    'square',
    'rotation',
    'omit',
    'orientation',
    'indicator',
    'indicatorUnder',
    'iv',
    'tweak',
    'nonce',
    'aad',
    'counter',
    'rails',
    'step',
    'width',
    'corner',
    'path',
    'a',
    'b',
    'period',
    'letters',
    'lowercase',
    'segment',
    'blockSize',
    'endian',
    'bytes',
    'blanks',
    'symbol',
    'alphabet',
    'separator',
    'zero',
    'book',
    'address',
    'pick',
    'start',
    'tagLength',
    'digest',
    'algorithm',
    'count',
    'keys',
    'entry',
    'method',
    'keyLength',
    'iterations',
    'salt',
    'preserveCase',
    'stripNonAlpha',
    'positions',
    'rings',
    'plugboard',
  ] as const) {
    if (params[name] !== undefined) options[name] = params[name]
  }
  return options
}

export function transformCipher(
  library: Readonly<CiphersLibrary>,
  operation: 'encode' | 'decode',
  params: Readonly<CipherToolParams>,
): CipherToolResult {
  const result = library.resolveCipher(params.cipher)[operation](params.text, cipherOptions(params))
  return {
    content: [{ type: 'text', text: result.text }],
    details: { cipher: result.cipher, operation: result.operation, options: result.options },
  }
}

/**
 * List the registered ciphers under their category, or describe one cipher.
 *
 * @param library - The loaded cipher library.
 * @param cipherName - Cipher to describe; omit to list.
 * @param category - Category the list keeps; ignored when `cipherName` is given.
 * @returns {CipherToolResult} The listing or the cipher's options.
 */
export function formatCipherInfo(
  library: Readonly<CiphersLibrary>,
  cipherName?: string,
  category?: string,
): CipherToolResult {
  if (cipherName === undefined) {
    const names = library
      .ciphers()
      .filter((name) => category === undefined || library.create(name).info().category === category)
    const groups = Map.groupBy(names, (name) => library.create(name).info().category)
    if (groups.size === 0) {
      return { content: [{ type: 'text', text: `No ciphers in category ${category}.` }] }
    }
    const lines = [...groups].flatMap(([current, members]) => [
      `${current}:`,
      ...members.map((name) => {
        const info = library.create(name).info()
        return `  ${name} [${info.family}] — ${info.description}`
      }),
    ])
    lines.push('', 'Call ciphers_info with a cipher name to see its options.')
    return { content: [{ type: 'text', text: lines.join('\n') }] }
  }

  const info = library.resolveCipher(cipherName).info()
  const lines = [
    `${info.label} (${info.name}) — ${info.category}, ${info.family}`,
    info.description,
    `Self-inverse: ${info.selfInverse ? 'yes' : 'no'}`,
    `Works on: ${info.worksOn}`,
  ]
  if (info.keyspace) lines.push(`Keyspace: ${info.keyspace}`)
  if (info.options.length > 0) {
    lines.push('Options:')
    for (const option of info.options) {
      const requirement = option.required ? 'required' : `default=${option.default ?? 'none'}`
      lines.push(`  ${option.name} (${option.type}, ${requirement}): ${option.description}`)
    }
  }
  return { content: [{ type: 'text', text: lines.join('\n') }], details: { info } }
}

/**
 * Decode with every shift and sort the decodings by `pairFit`, or `fit` without one, best first.
 * Shifts that tie, including every shift of a text without A-Z letters, stay in shift order.
 *
 * @param library - The loaded cipher library.
 * @param text - Caesar ciphertext.
 * @param language - Language the plaintext should read in; English by default.
 * @returns {Array<{ shift: number; text: string }>} All 25 decodings, best fit first.
 */
export function rankCaesarShifts(
  library: Readonly<Pick<CiphersLibrary, 'analyzeFrequency' | 'create'>>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
): Array<{ shift: number; text: string }> {
  const cipher = library.create('caesar')
  const decodings: Array<{ shift: number; text: string; fit: number }> = []
  for (let shift = 1; shift <= 25; shift++) {
    const result = cipher.decode(text, { shift })
    const analysis = library.analyzeFrequency(result.text, language)
    decodings.push({ shift, text: result.text, fit: analysis?.pairFit ?? analysis?.fit ?? 0 })
  }
  decodings.sort((left, right) => right.fit - left.fit)
  return decodings.map(({ shift, text: decoded }) => ({ shift, text: decoded }))
}

/**
 * A ranked line below the top one: the first `BRUTE_PREVIEW_LENGTH` characters and `…`, without
 * cutting a surrogate pair in half.
 *
 * @param text - The whole line.
 * @returns {string} The line, or its start when it is longer.
 */
export function preview(text: string): string {
  if (text.length <= BRUTE_PREVIEW_LENGTH) return text
  const splitsPair = /[\uD800-\uDBFF]/.test(text[BRUTE_PREVIEW_LENGTH - 1]!)
  return `${text.slice(0, BRUTE_PREVIEW_LENGTH - (splitsPair ? 1 : 0))}…`
}

/**
 * Brute-force a Caesar ciphertext for a model, best fit first as `rankCaesarShifts` orders it, so
 * the likely plaintext leads both the model's reading and the collapsed preview. Only the top line
 * carries the whole decoding; the others stop at `BRUTE_PREVIEW_LENGTH` characters and end in `…`,
 * so a long ciphertext costs one decoding plus 24 previews instead of 25 decodings.
 *
 * @param library - The loaded cipher library.
 * @param text - Caesar ciphertext.
 * @param language - Language the plaintext should read in; English by default.
 * @returns {CipherToolResult} One `shift=N -> text` line per shift, best fit first.
 */
export function bruteForceCaesar(
  library: Readonly<CiphersLibrary>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
): CipherToolResult {
  const lines = rankCaesarShifts(library, text, language).map(
    ({ shift, text: decoded }, rank) =>
      `shift=${String(shift).padStart(2)} -> ${rank === 0 ? decoded : preview(decoded)}`,
  )
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

export function formatFrequencyAnalysis(
  library: Readonly<Pick<typeof CiphersModule, 'analyzeFrequency' | 'scoreQuadgrams'>>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
): CipherToolResult {
  const analysis = library.analyzeFrequency(text, language)
  if (analysis === undefined) {
    return { content: [{ type: 'text', text: 'No A-Z letters found in input.' }] }
  }

  const maximum = analysis.counts[0]?.[1] ?? 1
  const lines = [`Frequency Analysis (${analysis.total} letters, lang=${analysis.language}):`, '']
  for (const [character, count] of analysis.counts) {
    const percentage = ((count / analysis.total) * 100).toFixed(1)
    const bar = '#'.repeat(Math.ceil((count / maximum) * 15))
    lines.push(`  ${character} ${String(count).padStart(4)} (${percentage.padStart(5)}%) ${bar}`)
  }
  lines.push(
    '',
    `Expected (${analysis.language}): ${analysis.reference.split('').join(' ')}`,
    `Actual:         ${analysis.counts.map(([character]) => character).join(' ')}`,
  )
  if (analysis.ic !== undefined) {
    lines.push(
      `Index of coincidence: ${analysis.ic.toFixed(4)} (${analysis.language} plaintext ~${analysis.referenceIc.toFixed(3)}, uniform random ~0.038)`,
    )
  }
  const quadgrams = analysis.language === 'en' ? library.scoreQuadgrams(text) : undefined
  if (quadgrams !== undefined) {
    lines.push(
      `Quadgram fit: ${quadgrams.fit.toFixed(2)} (en plaintext ~${quadgrams.referenceFit.toFixed(2)}, random letters ~${quadgrams.randomFit.toFixed(2)})`,
    )
  }
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

/**
 * Rank key lengths for a model. The error class comes from `library`: the tarball has no errors.ts.
 *
 * @param library - The loaded cipher library.
 * @param text - Vigenère ciphertext.
 * @param language - Language the plaintext should read in; English by default.
 * @param maxPeriod - Longest key length to try, 2 to `MAX_PERIOD`; 20 by default.
 * @returns {CipherToolResult} The ranked lengths and the Kasiski factors.
 * @throws {InvalidOptionError} When `maxPeriod` is above `MAX_PERIOD`.
 */
export function formatPeriodEstimate(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'estimatePeriod' | 'InvalidOptionError'>>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
  maxPeriod?: number,
): CipherToolResult {
  if (maxPeriod !== undefined && maxPeriod > MAX_PERIOD) {
    throw new library.InvalidOptionError('maxPeriod', maxPeriod, `must be at most ${MAX_PERIOD}`)
  }
  const analysis = library.estimatePeriod(text, language, maxPeriod)
  if (analysis.total === 0) {
    return { content: [{ type: 'text', text: 'No A-Z letters found in input.' }] }
  }
  if (analysis.periods.length === 0) {
    return {
      content: [
        {
          type: 'text',
          text: `Need at least 4 A-Z letters for a key length, got ${analysis.total}.`,
        },
      ],
    }
  }

  const last = analysis.periods.reduce((longest, { period }) => Math.max(longest, period), 2)
  const width = String(last).length
  const lines = [
    `Key length estimate (${analysis.total} letters, lang=${analysis.language}, lengths 2-${last}), most likely first:`,
    '',
  ]
  for (const { period, ic, key } of analysis.periods.slice(0, PERIOD_LINES)) {
    const keyText = key === undefined ? '' : `  key ${key}`
    lines.push(`  length ${String(period).padStart(width)}  IoC ${ic.toFixed(4)}${keyText}`)
  }
  if (analysis.periods.length > PERIOD_LINES) {
    lines.push(`  (${analysis.periods.length - PERIOD_LINES} more lengths ranked lower)`)
  }
  lines.push(
    '',
    `Column IoC near ${analysis.language} plaintext (~${analysis.referenceIc.toFixed(3)}) means one Caesar alphabet per column, near 0.038 a mix. A multiple of a length ranks right behind it.`,
  )
  const factors = analysis.factors
    .filter(({ distances }) => distances > 0)
    .slice(0, KASISKI_FACTORS)
    .map(({ factor, distances }) => `${factor} (${distances})`)
  lines.push(
    analysis.distances === 0
      ? 'Kasiski: no trigram repeats.'
      : `Kasiski: ${analysis.distances} distances between repeated trigrams; factors dividing the most: ${factors.join(', ')}.`,
    'Keys are Vigenère shifts: ciphers_decode with cipher vigenere and one of them reads the text. Beaufort shares the length, not the key.',
  )
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

/**
 * Options a candidate's first cipher still wants.
 *
 * @param library - The loaded cipher library.
 * @param found - One candidate of `guessFamily`.
 * @returns {string[]} Option names.
 */
function missingOptions(
  library: Readonly<Pick<CiphersLibrary, 'create'>>,
  found: Readonly<CiphersModule.FamilyCandidate>,
): string[] {
  const { ciphers, options = {}, needs = [] } = found
  const required = library
    .create(ciphers[0]!)
    .info()
    .options.filter(({ name, required }) => required && !Object.hasOwn(options, name))
    .map(({ name }) => name)
  return [...required, ...needs]
}

/**
 * What to call next for a candidate: the decode its first cipher needs, or the analysis before it.
 *
 * @param library - The loaded cipher library.
 * @param found - One candidate of `guessFamily`.
 * @returns {string} One sentence naming a tool.
 */
function nextStep(
  library: Readonly<Pick<CiphersLibrary, 'create'>>,
  found: Readonly<CiphersModule.FamilyCandidate>,
): string {
  const [first] = found.ciphers
  if (first === 'vigenere') {
    return 'ciphers_key_recover with cipher vigenere searches the key; ciphers_period_estimate shows the key lengths.'
  }
  if (first === 'substitution') {
    return 'ciphers_key_recover with cipher substitution searches the mixed alphabet; ciphers_caesar_brute ranks all 25 shifts.'
  }
  if (first === 'caesar' && found.options === undefined) {
    return 'ciphers_caesar_brute ranks all 25 shifts; ciphers_key_recover with cipher substitution solves a mixed alphabet.'
  }
  const given = Object.entries(found.options ?? {}).map(([name, value]) => `${name}=${value}`)
  const needed = missingOptions(library, found)
  const known = given.length === 0 ? '' : ` and ${given.join(', ')}`
  const missing = needed.length === 0 ? '' : `, which needs ${needed.join(' and ')}`
  const search =
    first === 'rail-fence'
      ? ' ciphers_key_recover with cipher columnar searches a columnar key.'
      : ''
  return `ciphers_decode with cipher ${first}${known}${missing}.${search}`
}

/**
 * The encoding a guess found, ahead of any cipher.
 *
 * @param found - `encoding` of a `guessFamily` result.
 * @returns {string[]} What it reads, why, and the call that decodes it.
 */
function encodingLines(found: Readonly<CiphersModule.EncodingGuess>): string[] {
  const what =
    found.name === 'decimal' ? 'decimal character codes that read' : `${found.name} that reads`
  const next =
    found.name === 'decimal' && /[\u0080-\u{10FFFF}]/u.test(found.text)
      ? 'Next: read each number as a Unicode code point. encodings_decode takes decimal as bytes.'
      : `Next: encodings_decode with encoding ${found.name}, from @agntn/encodings.`
  return [
    `Not a cipher by the look of it: ${what} ${quotedPreview(found.text)}.`,
    `   ${found.signal}`,
    `   ${next}`,
  ]
}

/**
 * Rank the cipher families a text may come from, for a model.
 *
 * @param library - The loaded cipher library.
 * @param text - Ciphertext.
 * @param language - Language the plaintext should read in; English by default.
 * @returns {CipherToolResult} The candidates, each with its signal and the next call.
 */
export function formatFamilyGuess(
  library: Readonly<Pick<CiphersLibrary, 'create'> & Pick<typeof CiphersModule, 'guessFamily'>>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
): CipherToolResult {
  const guess = library.guessFamily(text, language)
  const counted = `${guess.length} characters, ${guess.letters} A-Z letters`
  const encoding = guess.encoding === undefined ? [] : encodingLines(guess.encoding)
  if (guess.candidates.length === 0 && encoding.length === 0) {
    return {
      content: [
        {
          type: 'text',
          text: `No family fits (${counted}): no layout this package knows, and too few letters for statistics.`,
        },
      ],
    }
  }

  const ic =
    guess.ic === undefined
      ? ''
      : `, IoC ${guess.ic.toFixed(4)} (${guess.language} plaintext ~${guess.referenceIc.toFixed(3)}, uniform random ~0.038)`
  const lines = [
    `Family guess (${counted}, lang=${guess.language}${ic}), most likely first:`,
    '',
    ...encoding,
    ...(encoding.length > 0 && guess.candidates.length > 0 ? [''] : []),
  ]
  guess.candidates.forEach((found, index) => {
    lines.push(
      `${index + 1}. ${found.families.join(', ')} (${found.confidence}): ${found.ciphers.join(', ')}`,
      `   ${found.signal}`,
      `   Next: ${nextStep(library, found)}`,
    )
  })
  lines.push('', 'Candidates, not a verdict: only a decode that reads settles it.')
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

/**
 * Decrypted text on one line: JSON quotes, with DEL, C1, separators and format controls escaped.
 *
 * @param text - Decrypted text, which the ciphertext's author controls.
 * @param length - Code points kept inside the quotes; `…` follows when the text is longer.
 * @returns {string} The quoted preview.
 */
export function quotedPreview(text: string, length: number = BRUTE_PREVIEW_LENGTH): string {
  const characters = Array.from(text)
  const shown = JSON.stringify(characters.slice(0, length).join('')).replaceAll(
    /[\u007F-\u009F\u2028\u2029\p{Cf}]/gu,
    (character) => `\\u${character.codePointAt(0)!.toString(16).padStart(4, '0')}`,
  )
  return characters.length > length ? `${shown}…` : shown
}

/**
 * One probe hit on one line: its settings, the padding, how much prints and the start of the text.
 *
 * @param hit - A setting whose padding held.
 * @returns {string} The line, indented.
 */
function probeHitLine(hit: Readonly<CiphersModule.PassphraseProbeHit>): string {
  const settings = `digest ${hit.digest}, keyLength ${hit.keyLength}, iterations ${hit.iterations}`
  const reading =
    hit.text === undefined
      ? `not UTF-8, hex ${hit.hex.slice(0, PROBE_HEX_PREVIEW)}${hit.hex.length > PROBE_HEX_PREVIEW ? '…' : ''}`
      : quotedPreview(hit.text)
  return `  ${settings}: pad ${hit.padLength}, ${Math.round(hit.printable * 100)}% printable, ${reading}`
}

/**
 * Probe a `Salted__` blob for a model, with the error class from `library`.
 *
 * @param library - The loaded cipher library.
 * @param text - Base64 starting `U2FsdGVkX1`.
 * @param passphrase - The passphrase to try.
 * @param grid - Digests, key lengths and iteration counts; each defaults as `probePassphrase` says.
 * @returns {CipherToolResult} The hits, most printable first, against the count expected by chance.
 * @throws {InvalidOptionError} When a list is longer than `PROBE_LIST_LIMITS` allows.
 */
export function formatPassphraseProbe(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'probePassphrase' | 'InvalidOptionError'>>,
  text: string,
  passphrase: string,
  grid: Readonly<CiphersModule.PassphraseProbeGrid> = {},
): CipherToolResult {
  for (const [name, limit] of Object.entries(PROBE_LIST_LIMITS)) {
    const list = grid[name as keyof typeof PROBE_LIST_LIMITS]
    if (list !== undefined && list.length > limit) {
      throw new library.InvalidOptionError(name, list.length, `must list at most ${limit} values`)
    }
  }
  const probe = library.probePassphrase(text, passphrase, grid)
  const expected = `about ${Number(probe.expected.toPrecision(2))} expected by chance`
  const lines = [
    `Passphrase probe (salt ${probe.salt}, ${probe.blocks} ${probe.blocks === 1 ? 'block' : 'blocks'}, ${probe.tries} tries: digests ${probe.digests.join(', ')} × keyLength ${probe.keyLengths.join(', ')} × iterations ${probe.iterations.join(', ')}):`,
  ]
  if (probe.hits.length === 0) {
    lines.push(
      `Padding held in none of ${probe.tries} tries (${expected}): a wrong passphrase, settings outside this grid, or not this format. openssl enc -pbkdf2 and -iter derive the key with PBKDF2, which aes-passphrase does not take.`,
    )
    return { content: [{ type: 'text', text: lines.join('\n') }] }
  }
  lines.push(
    `Padding held in ${probe.hits.length} of ${probe.tries} tries, ${expected}. Most printable first:`,
    '',
    ...probe.hits.map((hit) => probeHitLine(hit)),
    '',
    'A wrong setting passes the padding check about once in 255 tries, nearly always with pad 1, and decrypts to bytes that are not text. ciphers_decode with cipher aes-passphrase, the same key and the digest, keyLength and iterations of a hit returns its whole text.',
  )
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

export type CribToolParams = {
  readonly ciphertexts: readonly string[]
  readonly crib?: string
  readonly known?: ReadonlyArray<Readonly<{ message: number; offset: number; text: string }>>
  readonly lang?: 'en' | 'pl' | 'ja'
  readonly limit?: number
}

/**
 * Characters of a text as JSON Schema's `maxLength` counts them: code points, not UTF-16 units.
 *
 * @param text - The text.
 * @returns {number} Its code points.
 */
function codePoints(text: string): number {
  return Array.from(text).length
}

type BrokenBound = readonly [option: string, value: unknown, reason: string]
type CribShow = Readonly<Pick<typeof CiphersModule, 'showCribBytes'>>
type CribDragResult = ReturnType<typeof CiphersModule.dragCrib>

/**
 * The first bound of the crib drag the arguments break, the same ones the schema states.
 *
 * @param params - Arguments of `ciphers_crib_drag`.
 * @returns {BrokenBound | undefined} The option, its value and the bound, or nothing when all hold.
 */
function cribBoundError(params: Readonly<CribToolParams>): BrokenBound | undefined {
  const known = params.known ?? []
  const bounds: ReadonlyArray<readonly [boolean, string, unknown, string]> = [
    [
      params.ciphertexts.length > MAX_CRIB_CIPHERTEXTS,
      'ciphertexts',
      params.ciphertexts.length,
      `must hold at most ${MAX_CRIB_CIPHERTEXTS}`,
    ],
    [
      params.ciphertexts.some((text) => text.length > MAX_CRIB_CIPHERTEXT_LENGTH),
      'ciphertexts',
      'one',
      `must each be at most ${MAX_CRIB_CIPHERTEXT_LENGTH} characters`,
    ],
    [
      params.ciphertexts.some(
        (text) => text.replaceAll(/\s/g, '').length > MAX_CRIB_CIPHERTEXT_DIGITS,
      ),
      'ciphertexts',
      'one',
      `must each be at most ${MAX_CRIB_CIPHERTEXT_DIGITS} hex digits`,
    ],
    [
      codePoints(params.crib ?? '') > MAX_CRIB_LENGTH,
      'crib',
      codePoints(params.crib ?? ''),
      `must be at most ${MAX_CRIB_LENGTH} characters`,
    ],
    [known.length > MAX_CRIB_KNOWN, 'known', known.length, `must hold at most ${MAX_CRIB_KNOWN}`],
    [
      known.some(({ text }) => codePoints(text) > MAX_CRIB_KNOWN_LENGTH),
      'known',
      'one',
      `text must be at most ${MAX_CRIB_KNOWN_LENGTH} characters`,
    ],
    [
      (params.limit ?? 0) > MAX_CRIB_LIMIT,
      'limit',
      params.limit,
      `must be at most ${MAX_CRIB_LIMIT}`,
    ],
  ]
  const broken = bounds.find(([fails]) => fails)
  return broken === undefined ? undefined : [broken[1], broken[2], broken[3]]
}

/**
 * The ranked places of a crib drag, one line each.
 *
 * @param library - The loaded cipher library.
 * @param drag - The drag's result.
 * @param crib - The crib as given.
 * @param count - How many ciphertexts there are.
 * @returns {string[]} The header, the places and a note on what was left out.
 */
function cribPlaceLines(
  library: CribShow,
  drag: CribDragResult,
  crib: string,
  count: number,
): string[] {
  const shown = library.showCribBytes([...new TextEncoder().encode(crib)])
  if (drag.total === 0) {
    return [
      `Crib "${shown}" fits no new place: it is longer than every ciphertext, contradicts the known key everywhere, or lies only on known key bytes.`,
    ]
  }
  const lines = [
    `Crib "${shown}" across ${count} ciphertexts (lang=${drag.language}), ${drag.total} places, most readable first:`,
    '',
  ]
  drag.candidates.forEach(({ message, offset, score, reveals }, index) => {
    const read = reveals
      .map((reveal) => `#${reveal.message} "${library.showCribBytes(reveal.bytes)}"`)
      .join(', ')
    lines.push(`${index + 1}. #${message} at ${offset} (score ${score.toFixed(2)}): ${read}`)
  })
  if (drag.total > drag.candidates.length) {
    lines.push(`(${drag.total - drag.candidates.length} more places ranked lower)`)
  }
  if (count === 2) {
    lines.push(
      'With two ciphertexts a place shows up once per side with the same reading: the crib is in one of them, the reading in the other.',
    )
  }
  return lines
}

/**
 * The key and plaintexts the known placements give.
 *
 * @param library - The loaded cipher library.
 * @param drag - The drag's result.
 * @returns {string[]} The key in hex and each plaintext, or a line saying nothing is known.
 */
function cribKnownLines(library: CribShow, drag: CribDragResult): string[] {
  if (drag.key.every((byte) => byte === undefined)) {
    return [
      'Nothing known yet. To accept a place, add { message, offset, text } to known and call again.',
    ]
  }
  const key = drag.key
    .map((byte) => (byte === undefined ? '??' : byte.toString(16).padStart(2, '0')))
    .join('')
  return [
    `Key (?? unknown): ${key}`,
    'Plaintexts (· unknown):',
    ...drag.plaintexts.map((bytes, message) => `#${message} "${library.showCribBytes(bytes)}"`),
    'To accept another place, add it to known and call again.',
  ]
}

/**
 * Drag a crib for a model: the ranked places, then the key and plaintexts `known` gives.
 *
 * @param library - The loaded cipher library.
 * @param params - Arguments of `ciphers_crib_drag`.
 * @returns {CipherToolResult} The ranked places and the state of the drag.
 * @throws {InvalidOptionError} When an argument breaks a bound or a placement does not fit.
 */
export function formatCribDrag(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<
    Pick<typeof CiphersModule, 'dragCrib' | 'showCribBytes' | 'InvalidOptionError'>
  >,
  params: Readonly<CribToolParams>,
): CipherToolResult {
  const broken = cribBoundError(params)
  if (broken !== undefined) throw new library.InvalidOptionError(...broken)
  const drag = library.dragCrib(params.ciphertexts, {
    ...(params.crib === undefined ? {} : { crib: params.crib }),
    ...(params.known === undefined ? {} : { known: params.known }),
    ...(params.lang === undefined ? {} : { language: params.lang }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  })
  const lines =
    params.crib === undefined
      ? []
      : [...cribPlaceLines(library, drag, params.crib, params.ciphertexts.length), '']
  lines.push(...cribKnownLines(library, drag))
  return { content: [{ type: 'text', text: lines.join('\n') }] }
}

export type HiddenTextToolParams = {
  text: string
  pick?: CiphersModule.HiddenTextPick
  letter?: number
  every?: number
  start?: number
  direction?: CiphersModule.HiddenTextDirection
  lang?: 'en' | 'pl' | 'ja'
}

/**
 * The arguments that read one candidate again.
 *
 * @param options - A reading of `rankHiddenText`.
 * @returns {string} `pick=... name=value`, in the order the options were set.
 */
function readingArguments(options: Readonly<CiphersModule.HiddenTextOptions>): string {
  return Object.entries(options)
    .map(([name, value]) => `${name}=${String(value)}`)
    .join(' ')
}

/**
 * Rank the usual hiding places of a text for a model, best first, with the arguments that read
 * each one again; only the top line is whole.
 *
 * @param library - The loaded cipher library.
 * @param text - Text that may hide a message.
 * @param language - Language the message should read in; English by default.
 * @returns {CipherToolResult} One line per reading, at most `HIDDEN_TEXT_LINES`.
 */
function formatHiddenTextRanking(
  library: Readonly<Pick<typeof CiphersModule, 'rankHiddenText'>>,
  text: string,
  language?: 'en' | 'pl' | 'ja',
): CipherToolResult {
  const ranking = library.rankHiddenText(text, language)
  const { candidates } = ranking
  if (candidates.length === 0) {
    return {
      content: [{ type: 'text', text: 'No reading has 5 or more A-Z letters.' }],
    }
  }
  const lift = candidates[0]!.lift
  const lines = [
    `Hidden text readings (${ranking.tried} tried, ${candidates.length} with 5 or more A-Z letters, lang=${ranking.language}), most like the language first:`,
    '',
    ...candidates.slice(0, HIDDEN_TEXT_LINES).map(({ options, text: reading, score }, rank) => {
      const scored = lift ? `${score.toFixed(2).padStart(5)}  ` : ''
      return `  ${scored}${readingArguments(options)} -> ${rank === 0 ? reading : preview(reading)}`
    }),
  ]
  if (candidates.length > HIDDEN_TEXT_LINES) {
    lines.push(`  (${candidates.length - HIDDEN_TEXT_LINES} more readings ranked lower)`)
  }
  lines.push(
    '',
    lift
      ? 'The number is how much likelier the letter pairs are than the same letters apart: above 0 reads like English, near 0 or below like letters picked at random. A short reading can rank high by chance, so read the top lines.'
      : `Without a pair table for ${ranking.language} the letters alone rank the readings, and a sample of the text fits as well as a message, so read past the top line.`,
    'Every nth word is not ranked, since words picked from a text read as the language anyway; pick every-word with every reads them.',
  )
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    details: { language: ranking.language, tried: ranking.tried, candidates },
  }
}

/**
 * Read the letters or words at the positions a model names, or rank the usual hiding places
 * when it names none. The error classes come from `library`, as in `formatPeriodEstimate`.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments.
 * @returns {CipherToolResult} The reading, or the ranking without `pick`.
 * @throws {MissingOptionError} When a reading option comes without `pick`, or `every` is missing.
 * @throws {InvalidOptionError} When an option does not apply to `pick` or is out of range. `lang`
 * only ranks, so with `pick` it changes nothing and gets no refusal.
 */
export function formatHiddenText(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<
    Pick<
      typeof CiphersModule,
      'readHiddenText' | 'rankHiddenText' | 'InvalidOptionError' | 'MissingOptionError'
    >
  >,
  params: Readonly<HiddenTextToolParams>,
): CipherToolResult {
  const { text, pick, letter, every, start, direction, lang } = params
  if (pick === undefined) {
    const stray = Object.entries({ letter, every, start, direction }).find(
      ([, value]) => value !== undefined,
    )
    if (stray !== undefined) throw new library.MissingOptionError('pick')
    return formatHiddenTextRanking(library, text, lang)
  }
  const options = { pick, letter, every, start, direction }
  const reading = library.readHiddenText(text, options)
  return {
    content: [{ type: 'text', text: reading === '' ? 'Nothing at those positions.' : reading }],
    details: {
      options: Object.fromEntries(
        Object.entries(options).filter(([, value]) => value !== undefined),
      ),
    },
  }
}

export type KeyRecoverToolParams = {
  readonly text: string
  readonly cipher: KeyRecoveryCipher
  readonly period?: number
  readonly keyLength?: number
  readonly symbolWidth?: number
  readonly starts?: number
  readonly seed?: number
  readonly lang?: 'en' | 'pl' | 'ja'
  readonly limit?: number
}

/** How the reply names each cipher, and the call that decodes the text with a key it found. */
const keyRecoveryTexts: Readonly<
  Record<KeyRecoveryCipher, readonly [label: string, next: string]>
> = {
  vigenere: ['Vigenère', 'ciphers_decode with cipher vigenere and the key reads the text.'],
  beaufort: ['Beaufort', 'ciphers_decode with cipher beaufort and the key reads the text.'],
  'variant-beaufort': [
    'Variant Beaufort',
    'Variant Beaufort decrypts as Vigenère encrypts: ciphers_encode with cipher vigenere and the key reads the text.',
  ],
  substitution: [
    'Substitution',
    'The key is the cipher letter of each plaintext letter A to Z, ? where the text never uses one: ciphers_decode with cipher substitution and the key reads the text.',
  ],
  columnar: ['Columnar', 'ciphers_decode with cipher columnar and the key reads the text.'],
  homophonic: [
    'Homophonic',
    'The key lists each plaintext letter with the symbols that stand for it. The text above is already decoded, one letter per symbol: correct the odd symbol by hand.',
  ],
}

const languageNames = { en: 'English', pl: 'Polish', ja: 'Japanese romaji' } as const

/**
 * The first bound of a key recovery the arguments break, the same ones the schema states.
 *
 * @param params - Arguments of `ciphers_key_recover`.
 * @returns {BrokenBound | undefined} The option, its value and the bound, or nothing when all hold.
 */
function keyRecoverBoundError(params: Readonly<KeyRecoverToolParams>): BrokenBound | undefined {
  const length = codePoints(params.text)
  if (length > MAX_TRANSFORM_TEXT_LENGTH) {
    return ['text', length, `must be at most ${MAX_TRANSFORM_TEXT_LENGTH} characters`]
  }
  if (params.period !== undefined && params.period > MAX_PERIOD) {
    return ['period', params.period, `must be at most ${MAX_PERIOD}`]
  }
  if (params.starts !== undefined && params.starts > MAX_HOMOPHONIC_STARTS) {
    return ['starts', params.starts, `must be at most ${MAX_HOMOPHONIC_STARTS}`]
  }
  return undefined
}

/**
 * How a key recovery reply orders its keys and what its fit means.
 *
 * @param recovery - The recovery.
 * @returns {string} The clause for the first line.
 */
function keyRecoveryOrder(recovery: Readonly<CiphersModule.KeyRecovery>): string {
  if (recovery.cipher === 'homophonic') {
    return 'best first, a key that piles symbols onto E, T and A below one with English letter counts. Fit is the mean log probability per quadgram'
  }
  return recovery.scoredBy === 'quadgrams'
    ? 'best fit first. Fit is the mean log probability per quadgram'
    : 'best first, a longer key below a shorter one that fits almost as well. Fit is the mean log probability per letter'
}

/**
 * Recover a key for a model: the keys found, best first, each with what it decodes to.
 *
 * @param library - The loaded cipher library.
 * @param params - Arguments of `ciphers_key_recover`.
 * @returns {CipherToolResult} The ranked keys, the fit plaintext and random letters score, and
 *   the call that reads the text.
 * @throws {InvalidOptionError} When an argument breaks a bound or belongs to another cipher.
 */
export function formatKeyRecovery(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'recoverKey' | 'InvalidOptionError'>>,
  params: Readonly<KeyRecoverToolParams>,
): CipherToolResult {
  const broken = keyRecoverBoundError(params)
  if (broken !== undefined) throw new library.InvalidOptionError(...broken)
  const recovery = library.recoverKey(params.text, {
    cipher: params.cipher,
    ...(params.lang === undefined ? {} : { language: params.lang }),
    ...(params.period === undefined ? {} : { period: params.period }),
    ...(params.keyLength === undefined ? {} : { keyLength: params.keyLength }),
    ...(params.symbolWidth === undefined ? {} : { symbolWidth: params.symbolWidth }),
    ...(params.starts === undefined ? {} : { starts: params.starts }),
    ...(params.seed === undefined ? {} : { seed: params.seed }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  })
  return { content: [{ type: 'text', text: keyRecoveryReply(recovery) }] }
}

/**
 * What a candidate's fit can and cannot tell the reader.
 * @param recovery - The recovery.
 * @returns {string[]} Caveats appropriate to the search.
 */
function keyRecoveryCaveats(recovery: Readonly<CiphersModule.KeyRecovery>): string[] {
  if (recovery.cipher === 'homophonic') return []
  const periodic =
    recovery.cipher === 'vigenere' ||
    recovery.cipher === 'beaufort' ||
    recovery.cipher === 'variant-beaufort'
  const thin = periodic
    ? recovery.candidates.flatMap(({ key }, index) =>
        recovery.letters < key.length * 5 ? [index + 1] : [],
      )
    : []
  const lines = [
    'The random-letter reference is unsearched; a high fit alone does not confirm a key.',
  ]
  if (thin.length > 0) {
    lines.push(
      `Candidates ${thin.join(', ')} have fewer than five letters per key position on average. Their fits can look like plaintext even on random input.`,
    )
  }
  return lines
}

/**
 * The reply of a key recovery: the scale, the keys best first, and the call that reads the text.
 *
 * @param recovery - The recovery.
 * @returns {string} The text a model gets.
 */
function keyRecoveryReply(recovery: Readonly<CiphersModule.KeyRecovery>): string {
  const [label, next] = keyRecoveryTexts[recovery.cipher]
  const homophonic = recovery.cipher === 'homophonic'
  const units = homophonic ? 'symbols' : 'letters'
  if (recovery.candidates.length === 0) {
    return `No ${label} key: ${recovery.letters} ${units} are too few to search.`
  }
  const lines = [
    `${label} keys for ${recovery.letters} ${units} (lang=${recovery.language}), ${keyRecoveryOrder(recovery)}: ${languageNames[recovery.language]} plaintext scores about ${recovery.referenceFit.toFixed(2)}, ${homophonic ? 'the same symbols shuffled' : 'random letters'} ${recovery.randomFit.toFixed(2)}.`,
    '',
    ...recovery.candidates.map(({ key, fit, text }, index) => {
      const length = index === 0 ? Infinity : BRUTE_PREVIEW_LENGTH
      const shown = homophonic ? quotedPreview(key, length) : key
      return `${index + 1}. key ${shown}, fit ${fit.toFixed(2)}: ${quotedPreview(text, length)}`
    }),
    '',
    ...keyRecoveryCaveats(recovery),
    `Only the top ${homophonic ? 'key and text are' : 'text is'} whole, the others stop at ${BRUTE_PREVIEW_LENGTH} characters. ${next}`,
  ]
  return lines.join('\n')
}

/** Code points the character inspection prints, one line each. */
export const CHARACTER_LINES = 40
/** Places a character line lists before it counts the rest. */
export const CHARACTER_POSITIONS = 8
/** Words that mix scripts the character inspection prints. */
export const MIXED_WORD_LINES = 20
/** Listed characters the inspection spells out in order. */
export const SEQUENCE_CHARACTERS = 64

export type CharactersInspectToolParams = {
  readonly text: string
  readonly script?: string
}

export type ZeroWidthToolParams = {
  readonly text: string
  readonly scheme?: ZeroWidthSchemeName
  readonly symbols?: string
  readonly separator?: string
  readonly digits?: number
  readonly unit?: ZeroWidthUnit
}

export type ZeroWidthHideToolParams = ZeroWidthToolParams & { readonly cover?: string }

/**
 * A code point the way Unicode writes it.
 *
 * @param codePoint - The code point.
 * @returns {string} `U+` and at least four hex digits.
 */
function codePointLabel(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`
}

/**
 * Characters as their code points, so an invisible one shows.
 *
 * @param text - Any characters.
 * @returns {string} `U+200B U+200C`, in order.
 */
function codePointLabels(text: string): string {
  return Array.from(text, (character) => codePointLabel(character.codePointAt(0) ?? 0)).join(' ')
}

/**
 * What a listed character is, in a few words.
 *
 * @param character - One occurrence of it.
 * @returns {string} Its code point, its name or script, and what it passes for.
 */
function characterLabel(character: Readonly<CiphersModule.SuspiciousCharacter>): string {
  const { kind, script, name, lookalike } = character
  const fallback = kind === 'combining' ? 'combining mark' : `${script} character`
  const parts = [`${codePointLabel(character.codePoint)} ${name ?? fallback}`]
  if (name !== undefined && kind === 'lookalike' && script !== 'Common') parts.push(`(${script})`)
  if (kind === 'invisible') parts.push('invisible')
  if (lookalike !== undefined) parts.push(`looks like ${JSON.stringify(lookalike)}`)
  return parts.join(' ')
}

/**
 * The places one character sits at, the first few spelled out.
 *
 * @param positions - Code point positions, from 1.
 * @returns {string} `at 5`, or `12 times at 3, 9 and 10 more`.
 */
function placesLabel(positions: readonly number[]): string {
  if (positions.length === 1) return `at ${positions[0]}`
  const shown = positions.slice(0, CHARACTER_POSITIONS).join(', ')
  const rest = positions.length - CHARACTER_POSITIONS
  return `${positions.length} times at ${shown}${rest > 0 ? ` and ${rest} more` : ''}`
}

/**
 * One line per listed code point, in the order each first shows up.
 *
 * @param characters - The listed characters.
 * @returns {string[]} At most `CHARACTER_LINES` lines and a count of the rest.
 */
function characterLines(characters: readonly CiphersModule.SuspiciousCharacter[]): string[] {
  const places = new Map<number, number[]>()
  const first = new Map<number, CiphersModule.SuspiciousCharacter>()
  for (const character of characters) {
    const seen = places.get(character.codePoint)
    if (seen === undefined) {
      places.set(character.codePoint, [character.position])
      first.set(character.codePoint, character)
    } else {
      seen.push(character.position)
    }
  }
  const lines = Array.from(first.values(), (character) => {
    return `  ${characterLabel(character)} ${placesLabel(places.get(character.codePoint) ?? [])}`
  })
  if (lines.length <= CHARACTER_LINES) return lines
  return [
    ...lines.slice(0, CHARACTER_LINES),
    `  (${lines.length - CHARACTER_LINES} more code points)`,
  ]
}

/**
 * The words that mix scripts, each with the skeleton to compare it by.
 *
 * @param words - Words from the report.
 * @returns {string[]} A heading and at most `MIXED_WORD_LINES` lines, or nothing.
 */
function mixedWordLines(words: readonly CiphersModule.MixedScriptWord[]): string[] {
  if (words.length === 0) return []
  const lines = words.slice(0, MIXED_WORD_LINES).map(({ word, position, scripts, skeleton }) => {
    return `  ${quotedPreview(word)} at ${position}: ${scripts.join(' and ')}, skeleton ${quotedPreview(skeleton)}`
  })
  if (words.length > MIXED_WORD_LINES) lines.push(`  (${words.length - MIXED_WORD_LINES} more)`)
  return ['', 'Words that mix scripts:', ...lines]
}

/**
 * The listed characters as a message of their own: their code points, and the ASCII they pass for.
 *
 * @param report - The inspection.
 * @param spelled - Whether a scheme already reads the invisible ones, which makes the order noise.
 * @returns {string[]} Up to two lines under a blank one, or nothing.
 */
function sequenceLines(
  report: Readonly<CiphersModule.CharacterReport>,
  spelled: boolean,
): string[] {
  const { characters } = report
  const shown = characters.slice(0, SEQUENCE_CHARACTERS)
  const rest = characters.length - shown.length
  const labels = shown.map(({ codePoint }) => codePointLabel(codePoint)).join(' ')
  const lines = spelled ? [] : [`In order: ${labels}${rest > 0 ? ` and ${rest} more` : ''}`]
  const passed = characters.map(({ lookalike }) => lookalike ?? '').join('')
  if (passed !== '') lines.push(`As the ASCII they pass for: ${quotedPreview(passed)}`)
  return lines.length === 0 ? [] : ['', ...lines]
}

/**
 * The arguments that read one zero-width candidate again.
 *
 * @param candidate - A reading of `rankZeroWidth`.
 * @returns {string} `scheme=330k`, or the symbols, width and unit of a scheme without a name.
 */
function zeroWidthArguments(candidate: Readonly<CiphersModule.ZeroWidthCandidate>): string {
  if (candidate.name !== undefined) return `scheme=${candidate.name}`
  const { symbols, digits, separator, unit } = candidate.scheme
  const parts = [`symbols="${codePointLabels(symbols.join(''))}"`]
  if (separator !== undefined) parts.push(`separator=${codePointLabels(separator)}`)
  if (digits !== undefined) parts.push(`digits=${digits}`)
  return [...parts, `unit=${unit}`].join(' ')
}

/**
 * What the invisible characters spell, when a built-in scheme reads them.
 *
 * @param library - The loaded cipher library.
 * @param text - The inspected text.
 * @returns {string[]} A line for the likeliest reading, or nothing.
 */
function hiddenMessageLines(
  library: Readonly<Pick<typeof CiphersModule, 'rankZeroWidth'>>,
  text: string,
): string[] {
  const [top] = library.rankZeroWidth(text).candidates
  if (top === undefined) return []
  return [
    '',
    `The invisible ones spell ${quotedPreview(top.text)} with ${zeroWidthArguments(top)}; ciphers_zero_width_read reads it whole.`,
  ]
}

/**
 * List the characters of a text that are not what they seem, for a model. Nothing invisible is
 * printed raw.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments.
 * @returns {CipherToolResult} The report as text, and whole in `details`.
 * @throws {InvalidOptionError} When `script` is not a Unicode script.
 */
export function formatCharacters(
  library: Readonly<Pick<typeof CiphersModule, 'inspectCharacters' | 'rankZeroWidth'>>,
  params: Readonly<CharactersInspectToolParams>,
): CipherToolResult {
  const { text, script } = params
  const report = library.inspectCharacters(
    text,
    script === undefined || script === '' ? {} : { script },
  )
  const total = Array.from(text).length
  if (report.characters.length === 0 && report.words.length === 0) {
    return {
      content: [
        {
          type: 'text',
          text: `Nothing odd in ${total} characters held against ${report.script}: no invisible character, no lookalike, no other script.`,
        },
      ],
      details: { script: report.script, characters: [], words: [] },
    }
  }
  const hidden = hiddenMessageLines(library, text)
  const lines = [
    `${report.characters.length} of ${total} characters are not what they seem, held against ${report.script}:`,
    '',
    ...characterLines(report.characters),
    ...mixedWordLines(report.words),
    ...sequenceLines(report, hidden.length > 0),
    ...hidden,
  ]
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    details: { script: report.script, characters: report.characters, words: report.words },
  }
}

/**
 * The characters a `symbols` or `separator` argument names.
 *
 * @param library - The loaded cipher library, for its error class.
 * @param name - The argument, for the error.
 * @param value - `U+200B U+200C`, or the characters themselves.
 * @returns {string[]} One string per character.
 * @throws {InvalidOptionError} When a `U+` entry is not a code point.
 */
function namedCharacters(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'InvalidOptionError'>>,
  name: string,
  value: string,
): string[] {
  if (!/^\s*U\+/i.test(value)) return Array.from(value)
  return value
    .trim()
    .split(/[\s,]+/)
    .map((entry) => {
      const codePoint = /^U\+[0-9A-F]{1,6}$/i.test(entry) ? Number.parseInt(entry.slice(2), 16) : -1
      if (codePoint < 0 || codePoint > 0x10ffff) {
        throw new library.InvalidOptionError(name, entry, 'must be U+ and one to six hex digits')
      }
      return String.fromCodePoint(codePoint)
    })
}

/**
 * A scheme built from the arguments that spell one out.
 *
 * @param library - The loaded cipher library, for its error classes.
 * @param params - The tool arguments, blanks already dropped.
 * @returns {ZeroWidthScheme} The scheme, bytes unless `unit` says otherwise.
 * @throws {InvalidOptionError} When `separator` is more than one character or a `U+` entry is bad.
 * @throws {MissingOptionError} Without `symbols`.
 */
function ownZeroWidthScheme(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'InvalidOptionError' | 'MissingOptionError'>>,
  params: Readonly<Omit<ZeroWidthToolParams, 'text' | 'scheme'>>,
): ZeroWidthScheme {
  const { symbols, separator, digits } = params
  if (symbols === undefined) throw new library.MissingOptionError('symbols')
  const [mark, ...more] =
    separator === undefined ? [] : namedCharacters(library, 'separator', separator)
  if (more.length > 0) {
    throw new library.InvalidOptionError('separator', separator, 'must be one character')
  }
  return {
    symbols: namedCharacters(library, 'symbols', symbols),
    unit: params.unit ?? 'byte',
    ...(mark === undefined ? {} : { separator: mark }),
    ...(digits === undefined ? {} : { digits }),
  }
}

/**
 * The scheme the zero-width arguments name, if they name one.
 *
 * @param library - The loaded cipher library, for its error classes.
 * @param params - The tool arguments.
 * @returns {ZeroWidthSchemeName | ZeroWidthScheme | undefined} A built-in name, a scheme built
 * from `symbols`, or nothing when neither is given.
 * @throws {InvalidOptionError} When `scheme` comes with the arguments of a scheme of your own.
 * @throws {MissingOptionError} When `separator`, `digits` or `unit` come without `symbols`.
 */
function zeroWidthScheme(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'InvalidOptionError' | 'MissingOptionError'>>,
  params: Readonly<ZeroWidthToolParams>,
): ZeroWidthSchemeName | ZeroWidthScheme | undefined {
  const own = {
    symbols: params.symbols === '' ? undefined : params.symbols,
    separator: params.separator === '' ? undefined : params.separator,
    digits: params.digits,
    unit: params.unit,
  }
  const stray = Object.entries(own).find(([, value]) => value !== undefined)
  if (stray === undefined) return params.scheme
  if (params.scheme === undefined) return ownZeroWidthScheme(library, own)
  throw new library.InvalidOptionError(
    stray[0],
    stray[1],
    'describes a scheme of your own, so it does not apply with scheme',
  )
}

/**
 * Rank the built-in schemes on a text for a model, with the arguments that read each again.
 *
 * @param library - The loaded cipher library.
 * @param text - Text that may carry hidden characters.
 * @returns {CipherToolResult} One line per reading, or what invisible characters there are.
 */
function formatZeroWidthRanking(
  library: Readonly<Pick<typeof CiphersModule, 'inspectCharacters' | 'rankZeroWidth'>>,
  text: string,
): CipherToolResult {
  const ranking = library.rankZeroWidth(text)
  if (ranking.candidates.length > 0) {
    const lines = [
      `Zero-width readings (${ranking.tried} schemes tried, ${ranking.candidates.length} read as text), printable ASCII first:`,
      '',
      ...ranking.candidates.map((candidate, rank) => {
        const reading = quotedPreview(candidate.text, rank === 0 ? Infinity : BRUTE_PREVIEW_LENGTH)
        return `  ${zeroWidthArguments(candidate)} -> ${reading}`
      }),
    ]
    return { content: [{ type: 'text', text: lines.join('\n') }], details: { ...ranking } }
  }
  const counts = new Map<number, number>()
  for (const { kind, codePoint } of library.inspectCharacters(text).characters) {
    if (kind === 'invisible') counts.set(codePoint, (counts.get(codePoint) ?? 0) + 1)
  }
  const kinds = Array.from(counts, ([codePoint, count]) => `${codePointLabel(codePoint)} ×${count}`)
  const found =
    kinds.length === 0
      ? 'No invisible character in this text, so nothing to read.'
      : `None of the ${ranking.tried} built-in schemes reads the invisible characters here: ${kinds.slice(0, CHARACTER_LINES).join(', ')}. Pass symbols in digit order, with digits or separator, for a scheme of your own.`
  return { content: [{ type: 'text', text: found }], details: { ...ranking } }
}

/**
 * Read the message a text hides in invisible characters, or rank the built-in schemes when the
 * model names none.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments.
 * @returns {CipherToolResult} The message alone, or the ranking.
 * @throws {InvalidOptionError} For arguments that clash or a scheme that cannot be read back.
 * @throws {MissingOptionError} When `symbols` is missing, or both `digits` and `separator`.
 * @throws {ZeroWidthError} When the hidden characters do not fit the scheme.
 */
export function formatZeroWidthRead(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<
    Pick<
      typeof CiphersModule,
      | 'readZeroWidth'
      | 'rankZeroWidth'
      | 'inspectCharacters'
      | 'InvalidOptionError'
      | 'MissingOptionError'
    >
  >,
  params: Readonly<ZeroWidthToolParams>,
): CipherToolResult {
  const scheme = zeroWidthScheme(library, params)
  if (scheme === undefined) return formatZeroWidthRanking(library, params.text)
  const message = library.readZeroWidth(params.text, { scheme })
  return {
    content: [
      {
        type: 'text',
        text: message === '' ? "None of the scheme's characters are in this text." : message,
      },
    ],
  }
}

/**
 * Hide a message in invisible characters for a model, `binary` unless it names a scheme.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments, `text` being the message.
 * @returns {CipherToolResult} The cover with the message inside, or the bare characters, and in
 * `details` the same text with the number of characters added.
 * @throws {InvalidOptionError} For arguments that do not go together, a scheme that cannot be
 * read back, a character the scheme cannot hold or a cover that carries its characters.
 * @throws {MissingOptionError} When `symbols` is missing, or both `digits` and `separator`.
 */
export function formatZeroWidthHide(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<
    Pick<typeof CiphersModule, 'hideZeroWidth' | 'InvalidOptionError' | 'MissingOptionError'>
  >,
  params: Readonly<ZeroWidthHideToolParams>,
): CipherToolResult {
  const scheme = zeroWidthScheme(library, params) ?? 'binary'
  const cover = params.cover ?? ''
  const hidden = library.hideZeroWidth(params.text, { scheme, cover })
  const added = Array.from(hidden).length - Array.from(cover).length
  if (hidden.length > MAX_FREQUENCY_TEXT_LENGTH) {
    throw new library.InvalidOptionError(
      'text',
      `${hidden.length} characters with the cover`,
      `are more than the ${MAX_FREQUENCY_TEXT_LENGTH} ciphers_zero_width_read takes; hide less, or use fewer digits`,
    )
  }
  return { content: [{ type: 'text', text: hidden }], details: { output: hidden, added } }
}

/** Rows the alignment tool lists. A longer map is refused, never cut short. */
export const MAX_ALIGNMENT_ROWS = 500
/** Code points of a row's text shown per side. */
export const ALIGNMENT_PREVIEW = 40

export type TextsAlignToolParams = {
  readonly left: string
  readonly right: string
  readonly tokens?: AlignmentTokens
  readonly compare?: AlignmentCompare
  readonly rows?: readonly unknown[]
}

type AlignmentLibrary = Readonly<
  Pick<typeof CiphersModule, 'alignTexts' | 'checkAlignment' | 'tokenizeTexts' | 'CipherError'>
>

/**
 * One side of a row: its tokens and the span they take.
 *
 * @param side - `left` or `right`.
 * @param range - The tokens of that side.
 * @returns {string} `left 0-2 [0,7)`.
 */
function alignmentRangeLabel(side: string, range: Readonly<CiphersModule.AlignmentRange>): string {
  return `${side} ${range.from}-${range.to} [${range.start},${range.end})`
}

/**
 * What a row holds, quoted, so nothing in the texts can pass for a line of the answer.
 *
 * @param row - One row.
 * @param texts - The two texts it was read from.
 * @returns {string} Both sides where they differ, one where they match.
 */
function alignmentRowText(
  row: Readonly<CiphersModule.AlignmentRow>,
  texts: Readonly<CiphersModule.AlignmentSources>,
): string {
  const left = quotedPreview(texts.left.slice(row.left.start, row.left.end), ALIGNMENT_PREVIEW)
  const right = quotedPreview(texts.right.slice(row.right.start, row.right.end), ALIGNMENT_PREVIEW)
  if (row.operation === 'insert') return `+ ${right}`
  if (row.operation === 'delete') return `- ${left}`
  if (row.operation === 'replace') return `${left} -> ${right}`
  return row.exact === true ? left : `${left} = ${right}`
}

/**
 * Tokens per operation: the left ones, the right ones for an insert.
 *
 * @param rows - Every row.
 * @returns {Record<AlignmentOperation, number>} The counts.
 */
function alignmentCounts(
  rows: readonly CiphersModule.AlignmentRow[],
): Record<AlignmentOperation, number> {
  const counts = { equal: 0, replace: 0, insert: 0, delete: 0 }
  for (const { operation, left, right } of rows) {
    counts[operation] += operation === 'insert' ? right.to - right.from : left.to - left.from
  }
  return counts
}

/**
 * What the rows leave unsaid, in the lines under them.
 *
 * @param alignment - The whole map.
 * @param texts - The two texts.
 * @returns {string[]} How to read a row, and the two caveats when they apply.
 */
function alignmentNotes(
  alignment: Readonly<CiphersModule.TextAlignment>,
  texts: Readonly<CiphersModule.AlignmentSources>,
): string[] {
  const { rows } = alignment
  const notes = [
    'Token ranges count from 0 and stop before the second number. [start,end) are UTF-16 offsets into each text.',
  ]
  if (rows.some((row) => row.operation === 'equal' && row.exact === false)) {
    notes.push(`A row with = holds tokens that match only as compared (${alignment.compare}).`)
  }
  if (rows.some((row) => row.ambiguous === true)) {
    notes.push(
      'Ambiguous means you can skip a pair in that row and still match just as many tokens.',
    )
  }
  if (texts.left !== texts.right && rows.every((row) => row.exact === true)) {
    notes.push(
      alignment.tokens === 'letters'
        ? 'The texts differ outside the tokens. Letter mode skips digits too.'
        : 'The texts differ only outside the tokens. Check the separators, including both ends.',
    )
  }
  return notes
}

/**
 * Check rows a model wrote or edited against the two texts.
 *
 * @param check - The verdict of `checkAlignment`.
 * @param cut - The texts as cut for the check, for the token counts.
 * @returns {CipherToolResult} The verdict as text, a broken map with its problems one per line.
 */
function formatAlignmentCheck(
  check: Readonly<CiphersModule.AlignmentCheck>,
  cut: Readonly<CiphersModule.TokenizedTexts>,
): CipherToolResult {
  const sizes = `${cut.left.tokens.length} left and ${cut.right.tokens.length} right tokens`
  if (check.valid) {
    return {
      content: [
        {
          type: 'text',
          text: `The rows hold: they cover all ${sizes} in order, and every equality checks out.`,
        },
      ],
      details: { valid: true, count: 0, problems: [] },
    }
  }
  const lines = [
    `The rows do not hold against ${sizes}, ${check.count} ${check.count === 1 ? 'problem' : 'problems'}:`,
    '',
    ...check.problems.map(({ code, at, message }) => `  ${at} ${code}: ${message}`),
  ]
  if (check.count > check.problems.length) {
    lines.push(`  (${check.count - check.problems.length} more)`)
  }
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    details: { valid: false, count: check.count, problems: check.problems },
  }
}

/**
 * Align two versions of a text for a model, or check the rows it passes against them.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments.
 * @returns {CipherToolResult} One line per row, or the verdict on `rows`.
 * @throws {CipherError} When the texts are too long to align, or give more rows than fit.
 */
export function formatAlignment(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: AlignmentLibrary,
  params: Readonly<TextsAlignToolParams>,
): CipherToolResult {
  const texts = { left: params.left, right: params.right }
  const options = {
    ...(params.tokens === undefined ? {} : { tokens: params.tokens }),
    ...(params.compare === undefined ? {} : { compare: params.compare }),
  }
  if (params.rows !== undefined) {
    const cut = library.tokenizeTexts(texts, options)
    return formatAlignmentCheck(library.checkAlignment(texts, { ...cut, rows: params.rows }), cut)
  }
  const alignment = library.alignTexts(texts, options)
  const { rows, tokens, compare } = alignment
  if (rows.length > MAX_ALIGNMENT_ROWS) {
    throw new library.CipherError(
      `The texts differ in too many places to list: ${rows.length} rows, over the ${MAX_ALIGNMENT_ROWS} limit. Align one section at a time.`,
    )
  }
  const counts = alignmentCounts(rows)
  const sizes = `${alignment.left.tokens.length} tokens against ${alignment.right.tokens.length}`
  const lines = [
    `${sizes}, cut as ${tokens} and compared ${compare}: ${counts.equal} equal, ${counts.replace} replaced, ${counts.insert} inserted, ${counts.delete} deleted.`,
    '',
    ...rows.map((row) => {
      const flag = row.ambiguous === true ? '  (ambiguous)' : ''
      return `  ${row.operation.padEnd(7)}  ${alignmentRangeLabel('left', row.left)}  ${alignmentRangeLabel('right', row.right)}  ${alignmentRowText(row, texts)}${flag}`
    }),
    '',
    ...alignmentNotes(alignment, texts),
  ]
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    details: { tokens, compare, counts, rows },
  }
}

/** Occurrences one channel lists in the whitespace inventory before it counts the rest. */
export const WHITESPACE_LINES = 20
/** Bits a whitespace reading prints; `details` keeps them all. */
export const WHITESPACE_BITS = 512
/** Stretches of spaces or tabs spelled out for one mixed run. */
const WHITESPACE_RUN_PARTS = 6

export type WhitespaceReadToolParams = {
  readonly text: string
  readonly channel?: WhitespaceChannel
  readonly zero?: string
  readonly one?: string
  readonly unmapped?: WhitespaceUnmapped
  readonly offset?: number
  readonly digits?: number
  readonly order?: WhitespaceOrder
  readonly unit?: ZeroWidthUnit
  readonly boundaries?: string
}

export type WhitespaceHideToolParams = {
  readonly text: string
  readonly cover: string
  readonly zero: string
  readonly one: string
  readonly digits?: number
  readonly order?: WhitespaceOrder
  readonly unit?: ZeroWidthUnit
  readonly perLine?: number
}

/**
 * A count with its noun.
 *
 * @param count - How many.
 * @param noun - The singular.
 * @returns {string} `1 bit`, `3 bits`.
 */
function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/**
 * A run of spaces and tabs in words, since printing it raw shows nothing.
 *
 * @param raw - The run.
 * @returns {string} `3 spaces`, or `1 space + 2 tabs` for a mixed one.
 */
function whitespaceRunLabel(raw: string): string {
  const parts = (raw.match(/ +|\t+/g) ?? []).map((part) => {
    return counted(part.length, part.startsWith(' ') ? 'space' : 'tab')
  })
  if (parts.length <= WHITESPACE_RUN_PARTS) return parts.join(' + ')
  return `${parts.slice(0, WHITESPACE_RUN_PARTS).join(' + ')} + …`
}

/**
 * One occurrence on a line of its own.
 *
 * @param occurrence - A line ending, a trailing run or a gap.
 * @returns {string} Its class, its place and, for a run, what it holds.
 */
function whitespaceOccurrenceLabel(
  occurrence: Readonly<CiphersModule.WhitespaceOccurrence>,
): string {
  const { line, column, start, end } = occurrence
  const where = `${occurrence.class} at line ${line}, column ${column} [${start},${end})`
  if (occurrence.channel === 'line-ending') return where
  return `${where}, ${whitespaceRunLabel(occurrence.raw)}`
}

/**
 * The occurrences worth a line each: the ones outside a channel's usual class.
 *
 * @param report - One channel of the inventory.
 * @param whole - Whether the model asked for this channel alone, which lists all of it.
 * @returns {ReadonlyArray<CiphersModule.WhitespaceOccurrence>} The occurrences to list.
 */
function whitespaceStandouts(
  report: Readonly<CiphersModule.WhitespaceChannelReport>,
  whole: boolean,
): ReadonlyArray<CiphersModule.WhitespaceOccurrence> {
  const { channel, occurrences } = report
  if (whole || channel === 'trailing') return occurrences
  if (channel === 'interior') return occurrences.filter((found) => found.class !== 'single')
  const counts: Readonly<Record<string, number | undefined>> = report.counts
  const [usual] = whitespaceSymbols[channel].toSorted((left, right) => {
    return (counts[right] ?? 0) - (counts[left] ?? 0)
  })
  return occurrences.filter((found) => found.class !== usual)
}

/**
 * How many occurrences a channel has of each class, in the order the channel names them.
 *
 * @param report - One channel of the inventory.
 * @returns {string} `lf 12, crlf 1`.
 */
function whitespaceCounts(report: Readonly<CiphersModule.WhitespaceChannelReport>): string {
  const counts: Readonly<Record<string, number | undefined>> = report.counts
  return whitespaceSymbols[report.channel]
    .concat(report.channel === 'trailing' ? ['mixed'] : [])
    .flatMap((name) => (counts[name] === undefined ? [] : [`${name} ${counts[name]}`]))
    .join(', ')
}

/**
 * One channel of the inventory as text.
 *
 * @param report - The channel.
 * @param whole - Whether to list all of it.
 * @returns {string[]} A count line, then at most `WHITESPACE_LINES` occurrences and what is left.
 */
function whitespaceChannelLines(
  report: Readonly<CiphersModule.WhitespaceChannelReport>,
  whole: boolean,
): string[] {
  const total = report.occurrences.length
  if (total === 0) return [`  ${report.channel}: none`]
  const listed = whitespaceStandouts(report, whole)
  const lines = [
    `  ${report.channel}: ${total} (${whitespaceCounts(report)})`,
    ...listed.slice(0, WHITESPACE_LINES).map((found) => `    ${whitespaceOccurrenceLabel(found)}`),
  ]
  if (listed.length > WHITESPACE_LINES) {
    lines.push(`    (${listed.length - WHITESPACE_LINES} more, not listed)`)
  }
  return lines
}

/**
 * The arguments that only mean something when bits are read.
 *
 * @param params - The tool arguments.
 * @returns {Array<[string, unknown]>} Each one given, by name.
 */
function whitespaceReadingArguments(
  params: Readonly<WhitespaceReadToolParams>,
): Array<[string, unknown]> {
  const { unmapped, offset, digits, order, unit } = params
  return Object.entries({ unmapped, offset, digits, order, unit }).filter(([, value]) => {
    return value !== undefined
  })
}

/**
 * List where a text keeps its line endings, trailing runs and gaps, for a model.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments, with neither `zero` nor `one`.
 * @returns {CipherToolResult} Counts for every channel, the occurrences that stand out and, in
 * `details`, the same with what was left off the list.
 * @throws {InvalidOptionError} When an argument for reading bits comes without a mapping.
 */
function formatWhitespaceInventory(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'inspectWhitespace' | 'InvalidOptionError'>>,
  params: Readonly<WhitespaceReadToolParams>,
): CipherToolResult {
  const [stray] = whitespaceReadingArguments(params)
  if (stray !== undefined) {
    throw new library.InvalidOptionError(
      stray[0],
      stray[1],
      'applies when bits are read, so pass channel, zero and one with it',
    )
  }
  const { channel, boundaries } = params
  const report = library.inspectWhitespace(params.text, {
    ...(channel === undefined ? {} : { channels: [channel] }),
    ...(boundaries === undefined || boundaries === '' ? {} : { boundaries }),
  })
  const whole = channel !== undefined
  const lines = [
    `${counted(report.lines, 'line')}. Spaces, tabs and line endings by position:`,
    '',
    ...report.channels.flatMap((found) => whitespaceChannelLines(found, whole)),
    '',
    'Places are line and column from 1, then [start,end) as UTF-16 offsets. Single spaces and the usual line ending are counted, not listed; pass channel to list one channel whole.',
    'This is what is there, not a sign that anything is hidden. To read a channel as bits pass channel with zero and one, such as channel trailing, zero space, one tab.',
  ]
  const channels = report.channels.map((found) => {
    const listed = whitespaceStandouts(found, whole)
    return {
      channel: found.channel,
      counts: found.counts,
      occurrences: listed.slice(0, WHITESPACE_LINES),
      omitted: Math.max(0, listed.length - WHITESPACE_LINES),
    }
  })
  return {
    content: [{ type: 'text', text: lines.join('\n') }],
    details: { lines: report.lines, channels },
  }
}

/**
 * The classes a `zero` or `one` argument names.
 *
 * @param value - Names parted by spaces or commas.
 * @returns {string[] | undefined} The names, or nothing for a blank argument.
 */
function whitespaceClassList(value: string | undefined): string[] | undefined {
  const names = (value ?? '').split(/[\s,]+/).filter((name) => name !== '')
  return names.length === 0 ? undefined : names
}

/**
 * The lines about places a reading left out.
 *
 * @param skipped - Places the mapping gave no bit.
 * @returns {string[]} One line naming the first few, or nothing.
 */
function whitespaceSkippedLines(
  skipped: ReadonlyArray<CiphersModule.WhitespaceOccurrence>,
): string[] {
  if (skipped.length === 0) return []
  const shown = skipped.slice(0, CHARACTER_POSITIONS).map(whitespaceOccurrenceLabel).join('; ')
  const rest = skipped.length - CHARACTER_POSITIONS
  return [
    `Left out ${counted(skipped.length, 'place')} the mapping gives no bit: ${shown}${rest > 0 ? `; and ${rest} more` : ''}`,
  ]
}

/**
 * What the bits of a reading decode to, on one line.
 *
 * @param reading - The reading.
 * @param params - The tool arguments, for how the bits were grouped.
 * @returns {string} The grouping, then the text or why there is none.
 */
function whitespaceDecodeLine(
  reading: Readonly<CiphersModule.WhitespaceReading>,
  params: Readonly<WhitespaceReadToolParams>,
): string {
  const { digits = 8, order = 'msb', unit = 'byte', offset = 0 } = params
  const after = offset > 0 ? `, the first ${counted(offset, 'bit')} passed over` : ''
  const grouping = `${counted(reading.groups, 'group')} of ${digits} bits as ${unit}, ${order} first${after}`
  if (reading.text === undefined) return `${grouping}: no text. ${reading.problem ?? ''}`
  return `${grouping}: ${quotedPreview(reading.text, Infinity)}`
}

/**
 * The options of `readWhitespace` a model set, the unset ones left to the library's defaults.
 *
 * @param params - The tool arguments.
 * @returns {object} `unmapped`, `offset`, `digits`, `order`, `unit` and `boundaries` as given.
 */
function whitespaceReadOptions(
  params: Readonly<WhitespaceReadToolParams>,
): Partial<CiphersModule.ReadWhitespaceOptions> {
  const { boundaries } = params
  return {
    ...Object.fromEntries(whitespaceReadingArguments(params)),
    ...(boundaries === undefined || boundaries === '' ? {} : { boundaries }),
  }
}

/**
 * List the whitespace of a text by position, or read one channel as bits under a mapping.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments.
 * @returns {CipherToolResult} The inventory, or the bits with what they decode to.
 * @throws {MissingOptionError} When `zero` or `one` comes without the other or without `channel`.
 * @throws {InvalidOptionError} For a mapping that cannot be read back or arguments that clash.
 * @throws {WhitespaceError} When a place has no bit and `unmapped` is not `skip`.
 */
export function formatWhitespaceRead(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<
    Pick<typeof CiphersModule, 'inspectWhitespace' | 'readWhitespace' | 'InvalidOptionError'>
  >,
  params: Readonly<WhitespaceReadToolParams>,
): CipherToolResult {
  const zero = whitespaceClassList(params.zero)
  const one = whitespaceClassList(params.one)
  if (zero === undefined && one === undefined) return formatWhitespaceInventory(library, params)
  const reading = library.readWhitespace(params.text, {
    channel: params.channel,
    zero,
    one,
    ...whitespaceReadOptions(params),
  } as CiphersModule.ReadWhitespaceOptions)
  const { bits, partial, skipped } = reading
  const details = {
    ...reading,
    skipped: skipped.slice(0, WHITESPACE_LINES),
    omitted: Math.max(0, skipped.length - WHITESPACE_LINES),
  }
  if (bits === '' && skipped.length === 0) {
    const text = `Nothing in the ${reading.channel} channel of this text, so there are no bits to read.`
    return { content: [{ type: 'text', text }], details }
  }
  const more = bits.length - WHITESPACE_BITS
  const lines = [
    `${reading.channel}: ${counted(bits.length, 'bit')}, ${(zero ?? []).join(', ')} as 0 and ${(one ?? []).join(', ')} as 1.`,
    `Bits: ${bits.slice(0, WHITESPACE_BITS)}${more > 0 ? `… (${more} more)` : ''}`,
    whitespaceDecodeLine(reading, params),
    ...(partial === ''
      ? []
      : [`${counted(partial.length, 'bit')} left over after the last whole group: ${partial}`]),
    ...whitespaceSkippedLines(skipped),
  ]
  return { content: [{ type: 'text', text: lines.join('\n') }], details }
}

/**
 * Hide a message at the line ends of a cover text for a model.
 *
 * @param library - The loaded cipher library.
 * @param params - The tool arguments, `text` being the message.
 * @returns {CipherToolResult} The cover with the message after its lines, and in `details` the
 * same text with the number of characters added.
 * @throws {MissingOptionError} Without `zero` or `one`.
 * @throws {InvalidOptionError} For a mapping that cannot be read back, a character that does not
 * fit the width, a cover that is too short or one that already ends lines in spaces or tabs.
 */
export function formatWhitespaceHide(
  /* oxlint-disable-next-line typescript/prefer-readonly-parameter-types */
  library: Readonly<Pick<typeof CiphersModule, 'hideWhitespace' | 'InvalidOptionError'>>,
  params: Readonly<WhitespaceHideToolParams>,
): CipherToolResult {
  const { cover, digits, order, unit, perLine } = params
  const set = Object.entries({ digits, order, unit, perLine }).filter(([, value]) => {
    return value !== undefined
  })
  const hidden = library.hideWhitespace(params.text, {
    cover,
    zero: whitespaceClassList(params.zero),
    one: whitespaceClassList(params.one),
    ...Object.fromEntries(set),
  } as CiphersModule.HideWhitespaceOptions)
  if (hidden.length > MAX_FREQUENCY_TEXT_LENGTH) {
    throw new library.InvalidOptionError(
      'text',
      `${hidden.length} characters with the cover`,
      `are more than the ${MAX_FREQUENCY_TEXT_LENGTH} ciphers_whitespace_read takes; hide less`,
    )
  }
  return {
    content: [{ type: 'text', text: hidden }],
    details: { output: hidden, added: hidden.length - cover.length },
  }
}
