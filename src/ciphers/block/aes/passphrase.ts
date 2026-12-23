import { base64 } from '@agntn/encodings/base64'
import {
  Md5Hasher,
  Sha1Hasher,
  Sha256Hasher,
  Sha512Hasher,
  evpBytesToKey,
  pbkdf2,
} from '@agntn/hashes'
import type { CipherBaseOptions, CipherInfo, CipherResult } from '../../../core/types.ts'
import { getOpt } from '../../../core/types.ts'
import { Cipher } from '../../../core/cipher.ts'
import {
  CipherError,
  InvalidOptionError,
  MissingOptionError,
  normalizeError,
} from '../../../core/errors.ts'
import {
  BYTES_OPTION,
  type Bytes,
  type PlainBytes,
  fromHex,
  pad,
  readBytes,
  readHex,
  readPlaintext,
  toHex,
  unpad,
  writePlaintext,
} from '../../../core/block-mode.ts'
import { aesCbc } from './cbc.ts'

const BLOCK_SIZE = 16
const SALT_SIZE = 8

/** `Salted__`, which OpenSSL and CryptoJS write before the salt; base64 turns it into `U2FsdGVkX1`. */
const MAGIC = [0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f]

/** 32 CryptoJS words; AES runs 38 rounds on a key that wide. */
export const MAX_PASSPHRASE_KEY_LENGTH = 1024

/** Keeps one call with the widest key near a second, PBKDF2 over SHA-512 included. */
export const MAX_PASSPHRASE_ITERATIONS = 100_000

/** KDF hashes: MD5 for CryptoJS, SHA-256 for `openssl enc` since 1.1.0. */
const DIGESTS = { md5: Md5Hasher, sha1: Sha1Hasher, sha256: Sha256Hasher, sha512: Sha512Hasher }

/** What a blob takes when nobody says: CryptoJS for `evp`, `openssl enc -pbkdf2` for `pbkdf2`. */
const KDF_DEFAULTS = {
  evp: { digest: 'md5', iterations: 1 },
  pbkdf2: { digest: 'sha256', iterations: 10_000 },
} as const

/** A KDF `kdf` names. */
export type PassphraseKdf = keyof typeof KDF_DEFAULTS

/** A hash `digest` names. */
export type PassphraseDigest = keyof typeof DIGESTS

/** The KDF settings a passphrase blob does not record. */
export type PassphraseSettings = {
  kdf: PassphraseKdf
  digest: PassphraseDigest
  keyLength: number
  iterations: number
}

/**
 * The passphrase in `key`, any text but empty.
 *
 * @param options - The cipher options.
 * @returns {string} The passphrase.
 * @throws {MissingOptionError} When `key` is missing or empty.
 */
export function readPassphrase(options: Readonly<CipherBaseOptions>): string {
  const key = options.key
  if (key === undefined || key === '') throw new MissingOptionError('key')
  if (typeof key !== 'string') throw new InvalidOptionError('key', key, 'must be a string')
  return key
}

function readKdf(options: Readonly<CipherBaseOptions>): PassphraseKdf {
  const kdf = getOpt<unknown>(options, 'kdf', 'evp')
  if (typeof kdf !== 'string' || !Object.hasOwn(KDF_DEFAULTS, kdf)) {
    throw new InvalidOptionError('kdf', kdf, 'must be evp or pbkdf2')
  }
  return kdf as PassphraseKdf
}

function readDigest(options: Readonly<CipherBaseOptions>, kdf: PassphraseKdf): PassphraseDigest {
  const digest = getOpt<unknown>(options, 'digest', KDF_DEFAULTS[kdf].digest)
  if (typeof digest !== 'string' || !Object.hasOwn(DIGESTS, digest)) {
    throw new InvalidOptionError('digest', digest, 'must be md5, sha1, sha256 or sha512')
  }
  return digest as PassphraseDigest
}

/**
 * KDF, digest, key length and iterations from the options, each checked against the format.
 *
 * @param options - Cipher options; left out, each takes the default of its KDF.
 * @returns {PassphraseSettings} The settings.
 * @throws {InvalidOptionError} For a KDF, digest, key length or iteration count out of range.
 */
export function readPassphraseSettings(options: Readonly<CipherBaseOptions>): PassphraseSettings {
  const kdf = readKdf(options)
  const digest = readDigest(options, kdf)
  const keyLength = getOpt<unknown>(options, 'keyLength', 256)
  if (
    !Number.isInteger(keyLength) ||
    (keyLength as number) < 128 ||
    (keyLength as number) > MAX_PASSPHRASE_KEY_LENGTH ||
    (keyLength as number) % 32 !== 0
  ) {
    throw new InvalidOptionError(
      'keyLength',
      keyLength,
      `must be 128 to ${MAX_PASSPHRASE_KEY_LENGTH} bits in steps of 32 (CryptoJS keySize times 32)`,
    )
  }
  const iterations = getOpt<unknown>(options, 'iterations', KDF_DEFAULTS[kdf].iterations)
  if (
    !Number.isInteger(iterations) ||
    (iterations as number) < 1 ||
    (iterations as number) > MAX_PASSPHRASE_ITERATIONS
  ) {
    throw new InvalidOptionError(
      'iterations',
      iterations,
      `must be an integer from 1 to ${MAX_PASSPHRASE_ITERATIONS}`,
    )
  }
  return {
    kdf,
    digest,
    keyLength: keyLength as number,
    iterations: iterations as number,
  }
}

function readSalt(options: Readonly<CipherBaseOptions>): Bytes {
  if (options.salt === undefined || options.salt === '') {
    return [...crypto.getRandomValues(new Uint8Array(SALT_SIZE))]
  }
  return fromHex(
    readHex(options.salt, 'salt', {
      fits: (digits) => digits === 2 * SALT_SIZE,
      rule: 'must be 16 hex digits',
    }),
  )
}

/**
 * KDF output, which a key of any length and the IV after it take from the front.
 *
 * @param passphrase - The passphrase, hashed as UTF-8.
 * @param salt - The 8-byte salt.
 * @param settings - KDF, digest, iterations and number of bytes to derive.
 * @returns {Bytes} The derived bytes.
 */
export function deriveKeyStream(
  passphrase: string,
  salt: Bytes,
  settings: Readonly<Omit<PassphraseSettings, 'keyLength'> & { length: number }>,
): Bytes {
  const Hasher = DIGESTS[settings.digest]
  const derive = settings.kdf === 'pbkdf2' ? pbkdf2 : evpBytesToKey
  return [
    ...derive(
      () => new Hasher(),
      new TextEncoder().encode(passphrase),
      Uint8Array.from(salt),
      settings.iterations,
      settings.length,
    ),
  ]
}

function deriveKey(
  passphrase: string,
  salt: Bytes,
  settings: Readonly<PassphraseSettings>,
): { key: Bytes; iv: Bytes } {
  const keyBytes = settings.keyLength / 8
  const derived = deriveKeyStream(passphrase, salt, { ...settings, length: keyBytes + BLOCK_SIZE })
  return { key: derived.slice(0, keyBytes), iv: derived.slice(keyBytes) }
}

/**
 * Salt and body of a base64 blob that starts with `Salted__`.
 *
 * @param text - The blob, base64.
 * @returns {{ salt: Bytes; body: Bytes }} The 8-byte salt and the whole 16-byte blocks after it.
 * @throws {CipherError} When the text is not base64, has no `Salted__` header or no whole blocks.
 */
export function readSaltedCiphertext(text: string): { salt: Bytes; body: Bytes } {
  let bytes: Bytes
  try {
    bytes = Array.from(base64.decode(text))
  } catch (e) {
    const reason = e instanceof Error ? e.message.replace(/^base64: /, '') : String(e)
    throw new CipherError(`[aes-passphrase] Ciphertext must be base64: ${reason}`)
  }
  const salted = MAGIC.every((byte, i) => bytes[i] === byte)
  const body = bytes.slice(MAGIC.length + SALT_SIZE)
  if (!salted || bytes.length < MAGIC.length + SALT_SIZE) {
    throw new CipherError(
      '[aes-passphrase] Ciphertext must start with Salted__ and an 8-byte salt (base64 U2FsdGVkX1)',
    )
  }
  if (body.length === 0 || body.length % BLOCK_SIZE !== 0) {
    throw new CipherError(
      `[aes-passphrase] Ciphertext after the salt must be whole 16-byte blocks, got ${body.length} bytes`,
    )
  }
  return { salt: bytes.slice(MAGIC.length, MAGIC.length + SALT_SIZE), body }
}

/**
 * The options a result reports: passphrase, mode, salt, `bytes` only when it is hex, then the KDF.
 *
 * @param passphrase - The passphrase as passed.
 * @param salt - The 8-byte salt.
 * @param options - The plain byte format and the KDF settings.
 * @returns {Record<string, unknown>} The result options.
 */
function resultOptions(
  passphrase: string,
  salt: Bytes,
  options: Readonly<{ bytes: PlainBytes; settings: Readonly<PassphraseSettings> }>,
): Record<string, unknown> {
  const { bytes, settings } = options
  return {
    key: passphrase,
    mode: 'cbc',
    salt: toHex(salt),
    ...(bytes === 'hex' && { bytes }),
    ...settings,
  }
}

/** What `CryptoJS.AES.encrypt(message, passphrase)` writes: `Salted__`, the salt and AES-CBC in base64. */
export class AesPassphrase extends Cipher {
  name(): string {
    return 'aes-passphrase'
  }

  info(): CipherInfo {
    return {
      name: 'aes-passphrase',
      label: 'AES (passphrase)',
      description:
        'What CryptoJS.AES.encrypt(message, passphrase) and openssl enc -a write: base64 starting U2FsdGVkX1 (Salted__, an 8-byte salt), AES-CBC with PKCS#7, key and IV from the passphrase through EVP_BytesToKey over MD5 or the hash digest picks. kdf pbkdf2 opens openssl enc -pbkdf2. UTF-8 text in, base64 out',
      category: 'block',
      family: 'substitution-permutation',
      selfInverse: false,
      worksOn: 'UTF-8 or hex, base64 out',
      options: [
        {
          name: 'key',
          type: 'string',
          required: true,
          description: 'The passphrase, any text, read as UTF-8',
        },
        {
          name: 'kdf',
          type: 'string',
          required: false,
          default: 'evp',
          description:
            'evp for EVP_BytesToKey, as in CryptoJS and plain openssl enc, or pbkdf2, as in openssl enc -pbkdf2 and -iter',
        },
        {
          name: 'digest',
          type: 'string',
          required: false,
          default: 'md5',
          description:
            'Hash for the KDF: md5 as in CryptoJS and openssl enc before 1.1.0, sha256 as in openssl enc since, sha1 or sha512. With kdf pbkdf2 the default is sha256',
        },
        {
          name: 'keyLength',
          type: 'number',
          required: false,
          default: 256,
          description: `Key length in bits, 128 to ${MAX_PASSPHRASE_KEY_LENGTH} in steps of 32: CryptoJS keySize times 32. Past 256 it runs AES with keyLength / 32 + 6 rounds, as CryptoJS does`,
        },
        {
          name: 'iterations',
          type: 'number',
          required: false,
          default: 1,
          description: `1 to ${MAX_PASSPHRASE_ITERATIONS}. With evp, hash passes per derived block: CryptoJS EvpKDF.cfg.iterations. With pbkdf2, the N of openssl enc -iter, 10000 by default`,
        },
        {
          name: 'salt',
          type: 'string',
          required: false,
          description:
            'Encoding only: 16 hex digits. Random when left out; decoding reads it from the ciphertext',
        },
        BYTES_OPTION,
      ],
      keyspace: 'set by the passphrase, not by keyLength',
    }
  }

  encode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    try {
      const passphrase = readPassphrase(options)
      const settings = readPassphraseSettings(options)
      const bytes = readBytes(options)
      const salt = readSalt(options)
      const { key, iv } = deriveKey(passphrase, salt, settings)
      const plaintext = pad(readPlaintext('aes-passphrase', text, bytes), BLOCK_SIZE)
      const ciphertext = aesCbc(plaintext, key, { operation: 'encrypt', iv })
      return {
        text: base64.encode(Uint8Array.from([...MAGIC, ...salt, ...ciphertext])),
        cipher: 'aes-passphrase',
        operation: 'encode',
        options: resultOptions(passphrase, salt, { bytes, settings }),
      }
    } catch (e) {
      throw normalizeError(e, 'aes-passphrase')
    }
  }

  decode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    try {
      const passphrase = readPassphrase(options)
      const settings = readPassphraseSettings(options)
      const bytes = readBytes(options)
      const { salt, body } = readSaltedCiphertext(text)
      const { key, iv } = deriveKey(passphrase, salt, settings)
      const decrypted = aesCbc(body, key, { operation: 'decrypt', iv })
      let plaintext: Bytes
      try {
        plaintext = unpad(
          { name: 'aes-passphrase', label: 'AES passphrase', blockSize: BLOCK_SIZE },
          decrypted,
        )
      } catch {
        throw new CipherError(
          '[aes-passphrase] Decrypted blocks do not end in PKCS#7 padding: wrong passphrase, kdf, digest, keyLength or iterations',
        )
      }
      return {
        text: writePlaintext('aes-passphrase', plaintext, bytes),
        cipher: 'aes-passphrase',
        operation: 'decode',
        options: resultOptions(passphrase, salt, { bytes, settings }),
      }
    } catch (e) {
      throw normalizeError(e, 'aes-passphrase')
    }
  }
}
