import { aesBlock } from './ciphers/block/aes/block.ts'
import { aesCtr } from './ciphers/block/aes/ctr.ts'
import { aesEcb } from './ciphers/block/aes/ecb.ts'
import { CipherError, InvalidOptionError } from './core/errors.ts'

const BLOCK_SIZE = 16

/**
 * Refuse a key that isn't 16, 24 or 32 bytes, naming its length and never its bytes.
 *
 * @param key - The key to check.
 * @throws {InvalidOptionError} For anything else.
 */
function checkKey(key: Uint8Array): void {
  if (!(key instanceof Uint8Array) || ![16, 24, 32].includes(key.length)) {
    const shape = key instanceof Uint8Array ? `${key.length} bytes` : typeof key
    throw new InvalidOptionError('key', shape, 'must be a Uint8Array of 16, 24 or 32 bytes')
  }
}

/**
 * Refuse data that is not a `Uint8Array`.
 *
 * @param data - The data to check.
 * @throws {CipherError} For anything else.
 */
function checkData(data: Uint8Array): void {
  if (!(data instanceof Uint8Array)) {
    throw new CipherError(`[aes] Data must be a Uint8Array, got ${typeof data}`)
  }
}

/**
 * AES-ECB on raw bytes: whole 16-byte blocks in, as many out, no padding and no hex.
 *
 * @param data - Whole 16-byte blocks; empty gives empty.
 * @param key - 16, 24 or 32 bytes for AES-128, AES-192 or AES-256.
 * @param operation - `'encrypt'` or `'decrypt'`.
 * @returns {Uint8Array} The transformed blocks, a new array.
 * @throws {InvalidOptionError} For a bad key or operation. The message names the key length only.
 * @throws {CipherError} When the data is not whole blocks.
 */
export function ecb(
  data: Uint8Array,
  key: Uint8Array,
  operation: 'encrypt' | 'decrypt',
): Uint8Array {
  checkKey(key)
  if (operation !== 'encrypt' && operation !== 'decrypt') {
    throw new InvalidOptionError('operation', operation, "must be 'encrypt' or 'decrypt'")
  }
  checkData(data)
  if (data.length % BLOCK_SIZE !== 0) {
    throw new CipherError(
      `[aes] Data must be whole ${BLOCK_SIZE}-byte blocks, got ${data.length} bytes`,
    )
  }
  return Uint8Array.from(aesEcb([...data], [...key], operation))
}

/**
 * AES-CTR on raw bytes: any length in, as many out, and decrypting is the same call.
 *
 * @param data - Any number of bytes; empty gives empty.
 * @param key - 16, 24 or 32 bytes for AES-128, AES-192 or AES-256.
 * @param counter - The first 16-byte counter block, counted up big-endian, wrapping to zero.
 * @returns {Uint8Array} The XORed data, a new array.
 * @throws {InvalidOptionError} For a bad key or counter. The message names the key length only.
 * @throws {CipherError} When the data is not a `Uint8Array`.
 */
export function ctr(data: Uint8Array, key: Uint8Array, counter: Uint8Array): Uint8Array {
  checkKey(key)
  if (!(counter instanceof Uint8Array) || counter.length !== BLOCK_SIZE) {
    const shape = counter instanceof Uint8Array ? `${counter.length} bytes` : typeof counter
    throw new InvalidOptionError('counter', shape, `must be a Uint8Array of ${BLOCK_SIZE} bytes`)
  }
  checkData(data)
  return Uint8Array.from(aesCtr([...data], [...key], [...counter]))
}

/** RFC 3394 §2.2 uses one register and 64-bit words. */
const WORD = 8

/**
 * Reject short inputs before expanding the key.
 *
 * @param data - Key material or wrapped bytes.
 * @param key - AES wrapping key.
 * @param inverse - Unwrap and check integrity.
 * @returns {Uint8Array} The transformed bytes.
 * @throws {CipherError} For short or partial words.
 */
function keyWrap(data: Uint8Array, key: Uint8Array, inverse: boolean): Uint8Array {
  checkKey(key)
  checkData(data)
  const minimum = inverse ? 24 : 16
  if (data.length < minimum || data.length % WORD !== 0) {
    throw new CipherError(
      `[aes] Key wrap needs at least ${minimum} bytes in multiples of 8, got ${data.length}`,
    )
  }

  return transformKey(data, key, inverse)
}

/**
 * Keep the register in the first half of the AES block.
 *
 * @param data - Validated input.
 * @param key - AES wrapping key.
 * @param inverse - Reverse the passes.
 * @returns {Uint8Array} Wrapped or verified bytes.
 */
function transformKey(data: Uint8Array, key: Uint8Array, inverse: boolean): Uint8Array {
  const aes = aesBlock([...key], inverse ? 'decrypt' : 'encrypt')
  const result = new Uint8Array(inverse ? data.length - WORD : data.length + WORD)
  const words = inverse ? result : result.subarray(WORD)
  const block = new Array<number>(BLOCK_SIZE).fill(0xa6)

  const xorCounter = (t: number) => {
    let counter = t
    for (let i = WORD - 1; counter > 0; i--) {
      block[i] = block[i]! ^ (counter & 0xff)
      counter = Math.floor(counter / 256)
    }
  }

  const count = words.length / WORD
  const pass = (t: number) => {
    const offset = ((t - 1) % count) * WORD
    for (let i = 0; i < WORD; i++) block[WORD + i] = words[offset + i]!
    if (inverse) xorCounter(t)
    const next = aes(block)
    for (let i = 0; i < WORD; i++) {
      block[i] = next[i]!
      words[offset + i] = next[WORD + i]!
    }
    if (!inverse) xorCounter(t)
  }

  if (inverse) {
    words.set(data.subarray(WORD))
    for (let i = 0; i < WORD; i++) block[i] = data[i]!
    for (let t = 6 * count; t > 0; t--) pass(t)
    checkRegister(block)
  } else {
    words.set(data)
    for (let t = 1; t <= 6 * count; t++) pass(t)
    for (let i = 0; i < WORD; i++) result[i] = block[i]!
  }
  return result
}

/**
 * Check all eight bytes before releasing any key material.
 *
 * @param block - Final AES block.
 * @throws {CipherError} For a mismatched register.
 */
function checkRegister(block: readonly number[]): void {
  let mismatch = 0
  for (let i = 0; i < WORD; i++) mismatch |= block[i]! ^ 0xa6
  if (mismatch !== 0) throw new CipherError('[aes] Key wrap integrity check failed')
}

/**
 * Wrap key material without padding (RFC 3394).
 *
 * @param data - Whole 8-byte words, at least two.
 * @param key - 16, 24 or 32 bytes.
 * @returns {Uint8Array} Eight more bytes than went in.
 * @throws {CipherError} For invalid key or data lengths.
 */
export function wrap(data: Uint8Array, key: Uint8Array): Uint8Array {
  return keyWrap(data, key, false)
}

/**
 * Return key material only if the RFC 3394 check passes.
 *
 * @param data - Wrapped bytes, at least 24.
 * @param key - The AES wrapping key.
 * @returns {Uint8Array} The original key material.
 * @throws {CipherError} If the integrity check fails.
 */
export function unwrap(data: Uint8Array, key: Uint8Array): Uint8Array {
  return keyWrap(data, key, true)
}
