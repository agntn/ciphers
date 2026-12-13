import { hex } from '@agntn/encodings/hex'
import type { CipherBaseOptions, CipherOption, CipherResult } from './types.ts'
import { getOpt } from './types.ts'
import { Cipher } from './cipher.ts'
import { CipherError, InvalidOptionError, MissingOptionError, normalizeError } from './errors.ts'

/** Bytes as plain numbers, so every step can take a readonly block and return a new one. */
export type Bytes = readonly number[]

/** A block cipher under one key, one way, as `aesBlock` and `camelliaBlock` hand it out. */
export type BlockFunction = (
  key: Bytes,
  operation: 'encrypt' | 'decrypt',
) => (block: Bytes) => Bytes

/** What a mode reads from the options besides the key. It goes to `run` and back in the result. */
export type BlockSettings = Readonly<Record<string, string | number>>

/** What the text helpers need to know about one block cipher in one mode. */
export interface BlockMode<Settings extends BlockSettings = Readonly<Record<string, string>>> {
  /** Registry name, used as the `[name]` error prefix and in the result. */
  readonly name: string
  /** How the error for a wrong key names the ciphertext, such as `AES-ECB`. */
  readonly label: string
  /** Mode reported in the result options, such as `ecb`. A stream cipher has none. */
  readonly mode?: string
  /** Block length in bytes. */
  readonly blockSize: number
  /**
   * `false` for a mode that runs the block cipher as a keystream, such as CFB: no PKCS#7 padding,
   * and the ciphertext is exactly as long as the plaintext. Default: padded.
   */
  readonly padding?: boolean
  /** Accepted key lengths in hex digits, as a list or as a test for one length. */
  readonly keyDigits: readonly number[] | ((digits: number) => boolean)
  /** Why a key of another shape is refused. */
  readonly keyError: string
  /**
   * Read the options the mode takes besides the key, throwing on a bad one. What it returns goes
   * to `run` and back in the result options.
   */
  readonly settings?: (options: Readonly<CipherBaseOptions>) => Settings
  /**
   * Transform the bytes, whole blocks unless `padding` is `false`, under a key of one of the
   * accepted lengths.
   */
  readonly run: (
    data: Bytes,
    key: Bytes,
    options: Readonly<{ operation: 'encrypt' | 'decrypt'; settings: Settings }>,
  ) => number[]
}

/** What the plain side of a byte cipher is: UTF-8 text, or hex for bytes that are not text. */
export type PlainBytes = 'text' | 'hex'

const PLAIN_BYTES: readonly unknown[] = ['text', 'hex']

/** The `bytes` option every byte cipher lists in its `info()`. */
export const BYTES_OPTION: CipherOption = {
  name: 'bytes',
  type: 'string',
  required: false,
  default: 'text',
  description:
    'What the plain side is: text for UTF-8 text, or hex to read and write hex there, for bytes that are not text',
}

/** The parts of a mode the checks on key, padding and ciphertext read, whatever its settings. */
type BlockShape = Pick<
  BlockMode,
  'name' | 'label' | 'blockSize' | 'padding' | 'keyDigits' | 'keyError'
>

/**
 * Bytes as lowercase hex, two digits each.
 *
 * @param bytes - Any bytes.
 * @returns {string} The hex.
 */
export function toHex(bytes: Bytes): string {
  return hex.encode(Uint8Array.from(bytes))
}

/**
 * Hex digits to bytes, two digits each. The caller has already checked the digits and the length.
 *
 * @param digits - An even number of hex digits.
 * @returns {number[]} One byte per pair.
 */
export function fromHex(digits: string): number[] {
  return Array.from(hex.decode(digits))
}

/**
 * XOR two runs of bytes, as long as the first.
 *
 * @param a - Any bytes.
 * @param b - At least as many bytes.
 * @returns {number[]} `a ^ b`.
 */
export function xorBytes(a: Bytes, b: Bytes): number[] {
  return a.map((byte, i) => byte ^ b[i]!)
}

/** A block cipher mode over whole blocks under one key, such as `aesEcb`. */
export type EcbFunction = (data: Bytes, key: Bytes, operation: 'encrypt' | 'decrypt') => number[]

/** A block cipher mode that also takes an IV of one block, such as `aesCbc`. */
export type CbcFunction = (
  data: Bytes,
  key: Bytes,
  options: Readonly<{ operation: 'encrypt' | 'decrypt'; iv: Bytes }>,
) => number[]

/**
 * ECB over any block cipher: every block on its own, so equal blocks in give equal blocks out.
 *
 * @param cipher - The block cipher.
 * @param blockSize - Block length in bytes.
 * @returns {EcbFunction} ECB over whole blocks.
 */
/* @__NO_SIDE_EFFECTS__ */ export function blockEcb(
  cipher: BlockFunction,
  blockSize: number,
): EcbFunction {
  return (data, key, operation) => {
    const transform = cipher(key, operation)
    const output: number[] = []
    for (let offset = 0; offset < data.length; offset += blockSize) {
      output.push(...transform(data.slice(offset, offset + blockSize)))
    }
    return output
  }
}

/**
 * CBC as NIST SP 800-38A §6.2 defines it, over any block cipher.
 *
 * @param cipher - The block cipher.
 * @param blockSize - Block length in bytes.
 * @returns {CbcFunction} CBC over whole blocks.
 */
/* @__NO_SIDE_EFFECTS__ */ export function blockCbc(
  cipher: BlockFunction,
  blockSize: number,
): CbcFunction {
  return (data, key, { operation, iv }) => {
    const transform = cipher(key, operation)
    const output: number[] = []
    let previous = iv
    for (let offset = 0; offset < data.length; offset += blockSize) {
      const block = data.slice(offset, offset + blockSize)
      if (operation === 'encrypt') {
        previous = transform(xorBytes(block, previous))
        output.push(...previous)
      } else {
        output.push(...xorBytes(transform(block), previous))
        previous = block
      }
    }
    return output
  }
}

/**
 * Read the required `iv` option: one block of hex digits, case and whitespace ignored.
 *
 * @param options - The options passed to the cipher.
 * @param blockSize - Block length in bytes; the IV takes twice as many hex digits.
 * @returns {string} The IV as lowercase hex.
 */
export function readIv(options: Readonly<CipherBaseOptions>, blockSize: number): string {
  const iv = options.iv
  if (iv === undefined || iv === '') throw new MissingOptionError('iv')
  if (typeof iv !== 'string') throw new InvalidOptionError('iv', iv, 'must be a string')
  const hex = iv.replaceAll(/\s/g, '').toLowerCase()
  const digits = 2 * blockSize
  if (!/^[0-9a-f]*$/.test(hex) || hex.length !== digits) {
    throw new InvalidOptionError(
      'iv',
      iv,
      `must be ${digits} hex digits (one ${blockSize}-byte block)`,
    )
  }
  return hex
}

/**
 * Read an optional hex option such as a nonce: whole bytes, case and whitespace ignored.
 *
 * @param value - The option as passed.
 * @param name - Option name for the error.
 * @param options - The length check in hex digits and its error message.
 * @returns {string} The value as lowercase hex.
 */
export function readHex(
  value: unknown,
  name: string,
  options: Readonly<{ fits: (digits: number) => boolean; rule: string }>,
): string {
  const { fits, rule } = options
  if (typeof value !== 'string') throw new InvalidOptionError(name, value, 'must be a string')
  const hex = value.replaceAll(/\s/g, '').toLowerCase()
  if (!/^[0-9a-f]*$/.test(hex) || hex.length % 2 !== 0 || !fits(hex.length)) {
    throw new InvalidOptionError(name, value, rule)
  }
  return hex
}

/**
 * Read the `bytes` option.
 *
 * @param options - The options passed to the cipher.
 * @returns {PlainBytes} `text` unless `hex` was asked for.
 */
export function readBytes(options: Readonly<CipherBaseOptions>): PlainBytes {
  const bytes = getOpt<unknown>(options, 'bytes', 'text')
  if (!PLAIN_BYTES.includes(bytes))
    throw new InvalidOptionError('bytes', bytes, 'must be text or hex')
  return bytes as PlainBytes
}

/**
 * The plain side as bytes: the UTF-8 of a text, or hex read as whole bytes.
 *
 * @param name - Cipher name for the error prefix.
 * @param text - The plaintext as passed.
 * @param bytes - What `text` is.
 * @returns {number[]} The bytes to encrypt.
 */
export function readPlaintext(name: string, text: string, bytes: PlainBytes): number[] {
  if (bytes === 'text') return [...new TextEncoder().encode(text)]
  const hex = text.replaceAll(/\s/g, '')
  if (!/^[0-9a-f]*$/i.test(hex)) {
    throw new CipherError(`[${name}] Text must be hex digits when bytes is hex`)
  }
  if (hex.length % 2 !== 0) {
    throw new CipherError(
      `[${name}] Text must be whole bytes (an even number of hex digits) when bytes is hex, got ${hex.length} hex digits`,
    )
  }
  return fromHex(hex)
}

/**
 * Decrypted bytes as the plain side: lowercase hex, or UTF-8 text that must decode without a fault.
 *
 * @param name - Cipher name for the error prefix.
 * @param plaintext - The decrypted bytes.
 * @param bytes - What to return.
 * @returns {string} The text or the hex.
 */
export function writePlaintext(name: string, plaintext: Bytes, bytes: PlainBytes): string {
  if (bytes === 'hex') return toHex(plaintext)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(plaintext))
  } catch {
    throw new CipherError(
      `[${name}] Decrypted bytes are not UTF-8 text; pass bytes: hex to get them as hex`,
    )
  }
}

function readKey(
  cipher: BlockShape,
  options: Readonly<CipherBaseOptions>,
): { hex: string; bytes: Bytes } {
  const key = options.key
  if (key === undefined || key === '') throw new MissingOptionError('key')
  if (typeof key !== 'string') throw new InvalidOptionError('key', key, 'must be a string')
  const hex = key.replaceAll(/\s/g, '').toLowerCase()
  const fits =
    typeof cipher.keyDigits === 'function'
      ? cipher.keyDigits(hex.length)
      : cipher.keyDigits.includes(hex.length)
  if (!/^[0-9a-f]*$/.test(hex) || !fits) {
    throw new InvalidOptionError('key', key, cipher.keyError)
  }
  return { hex, bytes: fromHex(hex) }
}

/**
 * Add PKCS#7 padding: 1 to `blockSize` bytes, each holding the count.
 *
 * @param bytes - Any number of bytes.
 * @param blockSize - Block length in bytes.
 * @returns {Bytes} Whole blocks.
 */
export function pad(bytes: Bytes, blockSize: number): Bytes {
  const fill = blockSize - (bytes.length % blockSize)
  return [...bytes, ...Array.from({ length: fill }, () => fill)]
}

/**
 * The PKCS#7 padding length decrypted blocks end in.
 *
 * @param bytes - Decrypted bytes, at least the last block.
 * @param blockSize - Block length in bytes.
 * @returns {number | undefined} 1 to `blockSize`, or nothing when the bytes do not end in padding.
 */
export function paddingLength(bytes: Bytes, blockSize: number): number | undefined {
  const fill = bytes.at(-1) ?? 0
  const valid = fill >= 1 && fill <= blockSize && bytes.slice(-fill).every((byte) => byte === fill)
  return valid ? fill : undefined
}

/**
 * Strip PKCS#7 padding, which is how a wrong key shows after decryption.
 *
 * @param cipher - Name, label and block length for the error.
 * @param bytes - Decrypted whole blocks.
 * @returns {Bytes} The bytes before the padding.
 */
export function unpad(
  cipher: Pick<BlockShape, 'name' | 'label' | 'blockSize'>,
  bytes: Bytes,
): Bytes {
  const fill = paddingLength(bytes, cipher.blockSize)
  if (fill === undefined) {
    throw new CipherError(
      `[${cipher.name}] Decrypted blocks do not end in PKCS#7 padding: wrong key, or not ${cipher.label} ciphertext`,
    )
  }
  return bytes.slice(0, -fill)
}

function readCiphertext(cipher: BlockShape, text: string): Bytes {
  const hex = text.replaceAll(/\s/g, '')
  if (!/^[0-9a-f]*$/i.test(hex)) {
    throw new CipherError(`[${cipher.name}] Ciphertext must be hex digits`)
  }
  if (cipher.padding === false) {
    if (hex.length % 2 !== 0) {
      throw new CipherError(
        `[${cipher.name}] Ciphertext must be whole bytes (an even number of hex digits), got ${hex.length} hex digits`,
      )
    }
    return fromHex(hex)
  }
  const digits = 2 * cipher.blockSize
  if (hex.length === 0 || hex.length % digits !== 0) {
    throw new CipherError(
      `[${cipher.name}] Ciphertext must be whole ${cipher.blockSize}-byte blocks (a multiple of ${digits} hex digits), got ${hex.length} hex digits`,
    )
  }
  return fromHex(hex)
}

/**
 * The options a result reports: the key, the mode, `bytes` only when it is hex, then the settings.
 *
 * @param cipher - The mode, if the cipher has one.
 * @param key - The key as lowercase hex.
 * @param options - The plain byte format and what the mode read besides the key.
 * @returns {Record<string, unknown>} The result options.
 */
function resultOptions(
  cipher: Pick<BlockMode, 'mode'>,
  key: string,
  options: Readonly<{ bytes: PlainBytes; settings: BlockSettings }>,
): Record<string, unknown> {
  const { bytes, settings } = options
  return {
    key,
    ...(cipher.mode && { mode: cipher.mode }),
    ...(bytes === 'hex' && { bytes }),
    ...settings,
  }
}

/**
 * Encrypt the UTF-8 bytes of a text, or hex bytes under `bytes: hex`: PKCS#7 padding unless the
 * mode has none, the bytes through the mode, hex out. Anything thrown on the way comes out as a
 * `CipherError`, with the mode's name in front when it was not one already.
 *
 * @param cipher - The block cipher and mode to run.
 * @param text - Any text, or hex under `bytes: hex`.
 * @param options - Carries the hex `key` and whatever else the mode reads; none when left out.
 * @returns {CipherResult} Lowercase hex, with the key and settings as they were read.
 */
export function encodeBlocks<Settings extends BlockSettings>(
  cipher: BlockMode<Settings>,
  text: string,
  options: Readonly<CipherBaseOptions> = {},
): CipherResult {
  try {
    const key = readKey(cipher, options)
    const settings = cipher.settings?.(options) ?? ({} as Settings)
    const bytes = readBytes(options)
    const data = readPlaintext(cipher.name, text, bytes)
    const plaintext = cipher.padding === false ? data : pad(data, cipher.blockSize)
    return {
      text: toHex(cipher.run(plaintext, key.bytes, { operation: 'encrypt', settings })),
      cipher: cipher.name,
      operation: 'encode',
      options: resultOptions(cipher, key.hex, { bytes, settings }),
    }
  } catch (e) {
    throw normalizeError(e, cipher.name)
  }
}

/**
 * Decrypt hex ciphertext back to text, or to hex under `bytes: hex`. Fails when the padding or
 * the UTF-8 does not hold, which is how a wrong key shows. A mode without padding has only the
 * UTF-8 check, and `bytes: hex` drops it. Errors come out as for `encodeBlocks`.
 *
 * @param cipher - The block cipher and mode to run.
 * @param text - Hex, whole blocks unless the mode has no padding; case and whitespace are ignored.
 * @param options - Carries the hex `key` and whatever else the mode reads; none when left out.
 * @returns {CipherResult} The decoded text or hex.
 */
export function decodeBlocks<Settings extends BlockSettings>(
  cipher: BlockMode<Settings>,
  text: string,
  options: Readonly<CipherBaseOptions> = {},
): CipherResult {
  try {
    const key = readKey(cipher, options)
    const settings = cipher.settings?.(options) ?? ({} as Settings)
    const bytes = readBytes(options)
    const ciphertext = readCiphertext(cipher, text)
    const decrypted = cipher.run(ciphertext, key.bytes, { operation: 'decrypt', settings })
    const plaintext = cipher.padding === false ? decrypted : unpad(cipher, decrypted)
    return {
      text: writePlaintext(cipher.name, plaintext, bytes),
      cipher: cipher.name,
      operation: 'decode',
      options: resultOptions(cipher, key.hex, { bytes, settings }),
    }
  } catch (e) {
    throw normalizeError(e, cipher.name)
  }
}

/**
 * A block cipher in one mode. `encode` and `decode` run the mode `mode()` picks through
 * `encodeBlocks` and `decodeBlocks`, so a subclass gives only its name, its info and its mode.
 */
export abstract class BlockCipher<
  Settings extends BlockSettings = Readonly<Record<string, string>>,
> extends Cipher {
  /** The block cipher and mode to run. Rijndael picks one by the `blockSize` option. */
  protected abstract mode(options: Readonly<CipherBaseOptions>): BlockMode<Settings>

  encode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    return encodeBlocks(this.mode(options), text, options)
  }

  decode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    return decodeBlocks(this.mode(options), text, options)
  }
}
