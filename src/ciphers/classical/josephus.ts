import { Cipher } from '../../core/cipher.ts'
import { InvalidOptionError, MissingOptionError } from '../../core/errors.ts'
import type {
  CipherBaseOptions,
  CipherInfo,
  CipherResult,
  JosephusOptions,
} from '../../core/types.ts'
import { applyBaseOptions, getOpt, processBaseOptions } from '../../core/utils.ts'

function validate(length: number, step: number, start: number): void {
  if (!Number.isInteger(length) || length < 0 || length > 0x7fff_ffff)
    throw new InvalidOptionError('length', length, 'must be an integer from 0 to 2147483647')
  if (!Number.isSafeInteger(step) || step < 1)
    throw new InvalidOptionError('step', step, 'must be a positive safe integer')
  if (!Number.isInteger(start) || start < 1 || start > Math.max(1, length))
    throw new InvalidOptionError('start', start, 'count from 1 within the input')
}

/**
 * Count from position 1 unless given another start. Return array indices, so the first seat is 0.
 *
 * @param length - Number of seats in the circle.
 * @param options - Count the starting seat as one. At `step`, take that seat out.
 * @returns {number[]} Original indices in elimination order.
 */
export function josephusOrder(
  length: number,
  options: Readonly<Pick<JosephusOptions, 'step' | 'start'>>,
): number[] {
  const { step, start = 1 } = options
  validate(length, step, start)
  const order: number[] = []
  if (length === 0) return order
  /** Each Fenwick range starts full. Remove the chosen seat during the rank search. */
  const tree = new Uint32Array(length + 1)
  for (let i = 1; i <= length; i++) tree[i] = i & -i
  const top = 2 ** Math.floor(Math.log2(length))
  let rank = start - 1
  for (let left = length; left > 0; left--) {
    rank = (rank + ((step - 1) % left)) % left
    let skip = rank
    let index = 0
    for (let bit = top; bit > 0; bit >>>= 1) {
      const next = index + bit
      if (next > length) continue
      const count = tree[next]!
      if (count > skip) tree[next] = count - 1
      else {
        index = next
        skip -= count
      }
    }
    order.push(index)
  }
  return order
}

function transform(
  text: string,
  opts: Readonly<CipherBaseOptions>,
  operation: 'encode' | 'decode',
): CipherResult {
  const base = processBaseOptions(opts)
  const chars = Array.from(applyBaseOptions(text, base))
  const step = getOpt<number | undefined>(opts, 'step', undefined)
  if (step === undefined) throw new MissingOptionError('step')
  const options = { step, start: getOpt(opts, 'start', 1), ...base }
  const order = josephusOrder(chars.length, options)
  const result: string[] = []
  for (let i = 0; i < order.length; i++) {
    const seat = order[i]!
    if (operation === 'encode') result[i] = chars[seat]!
    else result[seat] = chars[i]!
  }
  return { text: result.join(''), cipher: 'josephus', operation, options }
}

export class Josephus extends Cipher {
  name(): string {
    return 'josephus'
  }

  info(): CipherInfo {
    return {
      name: 'josephus',
      label: 'Josephus',
      description: 'Count around a circle, remove a character and resume at its next neighbour',
      category: 'classical',
      family: 'transposition',
      selfInverse: false,
      worksOn: 'all characters, moved',
      options: [
        {
          name: 'step',
          type: 'number',
          required: true,
          description: 'Remove every nth character still in the circle',
        },
        {
          name: 'start',
          type: 'number',
          required: false,
          default: 1,
          description: 'Position to count as one, from 1',
        },
      ],
    }
  }

  encode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    return transform(text, options, 'encode')
  }

  decode(text: string, options: Readonly<CipherBaseOptions> = {}): CipherResult {
    return transform(text, options, 'decode')
  }
}
