import type { CipherInfo, CipherResult, CipherBaseOptions } from '../../core/types.ts'
import { Cipher } from '../../core/cipher.ts'
import { applyBaseOptions, getOpt, processBaseOptions } from '../../core/utils.ts'
import { InvalidOptionError, normalizeError } from '../../core/errors.ts'

function transpose(
  text: string,
  { rails, operation }: Readonly<{ rails: number; operation: 'encode' | 'decode' }>,
): string {
  if (rails >= text.length) return text
  const chars = Array.from(text)
  if (rails >= chars.length) return text

  const cycle = 2 * (rails - 1)
  const result: string[] = []
  let index = 0
  for (let row = 0; row < rails; row++) {
    /** The zigzag visits each outer rail just once per cycle. */
    const outer = row === 0 || row === rails - 1
    let gap = outer ? cycle : cycle - 2 * row
    let pos = row
    while (pos < chars.length) {
      if (operation === 'encode') result[index] = chars[pos]!
      else result[pos] = chars[index]!
      index++
      pos += gap
      if (!outer) gap = cycle - gap
    }
  }
  return result.join('')
}

function validate(opts: Readonly<CipherBaseOptions>): {
  rails: number
  preserveCase: boolean
  stripNonAlpha: boolean
} {
  const rails = getOpt<number>(opts, 'rails', 3)
  if (!Number.isInteger(rails) || rails < 2)
    throw new InvalidOptionError('rails', rails, 'must be integer >= 2')
  return { rails, ...processBaseOptions(opts) }
}

export class RailFence extends Cipher {
  name(): string {
    return 'rail-fence'
  }

  info(): CipherInfo {
    return {
      name: 'rail-fence',
      label: 'Rail Fence',
      description: 'Transposition cipher — text written in zigzag pattern across N rails',
      category: 'classical',
      family: 'transposition',
      selfInverse: false,
      worksOn: 'all characters, moved',
      options: [
        {
          name: 'rails',
          type: 'number',
          required: false,
          default: 3,
          description: 'Number of rails (2 or more)',
        },
      ],
      keyspace: '~n (number of rails)',
    }
  }

  encode(text: string, options?: Readonly<CipherBaseOptions>): CipherResult {
    try {
      const { rails, ...base } = validate(options ?? {})
      return {
        text: transpose(applyBaseOptions(text, base), { rails, operation: 'encode' }),
        cipher: 'rail-fence',
        operation: 'encode',
        options: { rails, ...base },
      }
    } catch (e) {
      throw normalizeError(e, 'rail-fence')
    }
  }

  decode(text: string, options?: Readonly<CipherBaseOptions>): CipherResult {
    try {
      const { rails, ...base } = validate(options ?? {})
      return {
        text: transpose(applyBaseOptions(text, base), { rails, operation: 'decode' }),
        cipher: 'rail-fence',
        operation: 'decode',
        options: { rails, ...base },
      }
    } catch (e) {
      throw normalizeError(e, 'rail-fence')
    }
  }
}
