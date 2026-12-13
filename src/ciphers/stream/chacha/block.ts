import type { Bytes } from '../../../core/block-mode.ts'
import { type NonceOptions, bytesLe, checkCounter, rotl, wordsLe, xorKeystream } from '../words.ts'

/** "expand 32-byte k" as four little-endian words, the first row of every ChaCha state. */
const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574] as const

/** The largest block counter of RFC 8439, which keeps it in one 32-bit word. */
export const CHACHA_MAX_COUNTER = 0xffffffff

const QUARTERS = [
  { a: 0, b: 4, c: 8, d: 12 },
  { a: 1, b: 5, c: 9, d: 13 },
  { a: 2, b: 6, c: 10, d: 14 },
  { a: 3, b: 7, c: 11, d: 15 },
  { a: 0, b: 5, c: 10, d: 15 },
  { a: 1, b: 6, c: 11, d: 12 },
  { a: 2, b: 7, c: 8, d: 13 },
  { a: 3, b: 4, c: 9, d: 14 },
] as const

/**
 * The 20 rounds of RFC 8439 §2.3, without adding the input back.
 *
 * @param input - The 16 state words.
 * @returns {number[]} The 16 words after the rounds.
 */
export function chachaRounds(input: readonly number[]): number[] {
  const x = [...input]
  for (let round = 0; round < 10; round++) {
    for (const { a, b, c, d } of QUARTERS) {
      x[a] = (x[a]! + x[b]!) >>> 0
      x[d] = rotl(x[d]! ^ x[a]!, 16)
      x[c] = (x[c]! + x[d]!) >>> 0
      x[b] = rotl(x[b]! ^ x[c]!, 12)
      x[a] = (x[a]! + x[b]!) >>> 0
      x[d] = rotl(x[d]! ^ x[a]!, 8)
      x[c] = (x[c]! + x[d]!) >>> 0
      x[b] = rotl(x[b]! ^ x[c]!, 7)
    }
  }
  return x
}

/**
 * The ChaCha20 block function of RFC 8439 §2.3: 64 bytes of keystream for one counter.
 *
 * @param key - 32 key bytes.
 * @param counter - The 32-bit block counter.
 * @param nonce - 12 nonce bytes.
 * @returns {number[]} 64 bytes of keystream.
 */
export function chachaBlock(key: Bytes, counter: number, nonce: Bytes): number[] {
  const state = [...SIGMA, ...wordsLe(key), counter, ...wordsLe(nonce)]
  const mixed = chachaRounds(state)
  return bytesLe(mixed.map((word, i) => (word + state[i]!) >>> 0))
}

/**
 * HChaCha20 of draft-irtf-cfrg-xchacha §2.2: first and last rows, nothing added back.
 *
 * @param key - 32 key bytes.
 * @param nonce - 16 nonce bytes.
 * @returns {number[]} A 32-byte subkey.
 */
export function hchacha20(key: Bytes, nonce: Bytes): number[] {
  const mixed = chachaRounds([...SIGMA, ...wordsLe(key), ...wordsLe(nonce)])
  return bytesLe([...mixed.slice(0, 4), ...mixed.slice(12)])
}

/**
 * ChaCha20 of RFC 8439 §2.4, which encrypts and decrypts alike.
 *
 * @param data - Any number of bytes.
 * @param key - 32 key bytes.
 * @param options - 12 nonce bytes and the first block counter.
 * @returns {number[]} As many bytes as came in.
 * @throws {InvalidOptionError} When the data needs a counter past 2^32 - 1.
 */
export function chacha20Xor(data: Bytes, key: Bytes, options: NonceOptions): number[] {
  const { nonce, counter } = options
  checkCounter(counter, data.length, CHACHA_MAX_COUNTER)
  return xorKeystream(data, (index) => chachaBlock(key, counter + index, nonce))
}
