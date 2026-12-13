import { beforeAll, describe, expect, it } from 'vite-plus/test'
import type { TSchema } from 'typebox'
import { Value } from 'typebox/value'
import { create } from '../../src/index.ts'
import { builtinCiphers } from '../../src/core/ciphers.ts'
import ciphersExtension from '../../extensions/pi/ciphers.ts'
import { keyRecoverTool, periodEstimateTool } from '../../src/tools.ts'

type ToolResult = {
  readonly content: ReadonlyArray<{ readonly type: string; readonly text: string }>
  readonly details?: Readonly<Record<string, unknown>>
}

type RegisteredTool = {
  name: string
  promptGuidelines?: readonly string[]
  parameters: TSchema & {
    properties?: Record<string, unknown>
  }
  execute(toolCallId: string, params: Readonly<Record<string, unknown>>): Promise<ToolResult>
  renderCall?: (args: unknown, theme: unknown) => { render(width: number): string[] }
  renderResult?: (
    result: Readonly<ToolResult>,
    options: Readonly<{ expanded: boolean; isPartial: boolean }>,
    theme: Readonly<Record<string, unknown>>,
  ) => unknown
}

const tools = new Map<string, RegisteredTool>()

function isRegisteredTool(value: unknown): value is RegisteredTool {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'name') === 'string' &&
    typeof Reflect.get(value, 'execute') === 'function'
  )
}

function getTool(name: string): RegisteredTool {
  const tool = tools.get(name)
  if (tool === undefined) throw new Error(`Tool not registered: ${name}`)
  return tool
}

beforeAll(async () => {
  const api = {
    registerTool(tool: unknown) {
      if (!isRegisteredTool(tool)) throw new Error('Invalid tool registration')
      tools.set(tool.name, tool)
    },
  }

  // SAFETY: the extension uses only registerTool; this test double implements that runtime member.
  await ciphersExtension(api as unknown as Parameters<typeof ciphersExtension>[0])
})

describe('Pi extension', () => {
  it('registers every cipher tool', () => {
    expect([...tools.keys()]).toEqual([
      'ciphers_encode',
      'ciphers_decode',
      'ciphers_caesar_brute',
      'ciphers_frequency',
      'ciphers_period_estimate',
      'ciphers_family_guess',
      'ciphers_passphrase_probe',
      'ciphers_crib_drag',
      'ciphers_hidden_text_read',
      'ciphers_characters_inspect',
      'ciphers_zero_width_read',
      'ciphers_zero_width_hide',
      'ciphers_whitespace_read',
      'ciphers_whitespace_hide',
      'ciphers_texts_align',
      'ciphers_key_recover',
      'ciphers_info',
    ])
  })

  it('keeps key formats in cipher help rather than the prompt', async () => {
    const prompt = ['ciphers_encode', 'ciphers_decode']
      .flatMap((name) => getTool(name).promptGuidelines ?? [])
      .join('\n')
    expect(prompt).toContain('ciphers_info')
    const info = getTool('ciphers_info')
    for (const cipher of builtinCiphers) {
      if (create(cipher).info().category === 'classical') continue
      expect(prompt).not.toContain(`(${cipher})`)
      const result = await info.execute('info', { cipher })
      expect(result.content[0]?.text, cipher).toMatch(
        /key \(string, [^)]+\): .*(hex digits|passphrase|password)/,
      )
    }
  })

  it('renders the results whose width the tool cannot bound', () => {
    for (const name of [
      'ciphers_encode',
      'ciphers_decode',
      'ciphers_caesar_brute',
      'ciphers_crib_drag',
      'ciphers_hidden_text_read',
      'ciphers_zero_width_read',
      'ciphers_zero_width_hide',
      'ciphers_whitespace_read',
      'ciphers_whitespace_hide',
      'ciphers_texts_align',
      'ciphers_key_recover',
    ]) {
      expect(getTool(name).renderResult).toBeTypeOf('function')
    }
    for (const name of [
      'ciphers_frequency',
      'ciphers_period_estimate',
      'ciphers_family_guess',
      'ciphers_passphrase_probe',
      'ciphers_characters_inspect',
      'ciphers_info',
    ]) {
      expect(getTool(name).renderResult).toBeUndefined()
    }
  })

  it('lists the stream ciphers in their own category', async () => {
    const list = await getTool('ciphers_info').execute('info', {})
    expect(list.content[0]?.text).toContain('\nstream:\n  rabbit [arx]')
    const block = await getTool('ciphers_info').execute('info', { category: 'block' })
    expect(block.content[0]?.text).not.toContain('rabbit')
    const stream = await getTool('ciphers_info').execute('info', { category: 'stream' })
    expect(stream.content[0]?.text).toMatch(/^stream:\n {2}rabbit \[arx\] — Rabbit stream cipher/)
  })

  it('describes ciphers for discovery', async () => {
    const info = getTool('ciphers_info')

    const list = await info.execute('info', {})
    expect(list.content[0]?.text).toMatch(/^classical:\n {2}caesar \[substitution-shift\]/)
    expect(list.content[0]?.text).toContain('enigma [rotor]')
    expect(list.content[0]?.text).toContain('\nblock:\n  aes [substitution-permutation]')
    const classical = await info.execute('info', { category: 'classical' })
    expect(classical.content[0]?.text).toContain('enigma [rotor]')
    expect(classical.content[0]?.text).not.toMatch(/\baes\b/)
    const block = await info.execute('info', { category: 'block' })
    expect(block.content[0]?.text).toMatch(
      /^block:\n {2}aes \[substitution-permutation\].*\n {2}aes-cbc \[substitution-permutation\].*\n {2}aes-cfb \[substitution-permutation\].*\n {2}aes-ofb \[substitution-permutation\].*\n {2}aes-ctr \[substitution-permutation\].*\n {2}aes-ccm \[substitution-permutation\].*\n {2}aes-ocb \[substitution-permutation\].*\n {2}aes-lrw \[substitution-permutation\].*\n {2}aes-xts \[substitution-permutation\].*\n {2}aes-cbc-mac \[substitution-permutation\].*\n {2}aes-passphrase \[substitution-permutation\].*\n {2}rijndael \[substitution-permutation\].*\n {2}des \[feistel\].*\n {2}desx \[feistel\].*\n {2}triple-des \[feistel\].*\n {2}triple-des-cbc \[feistel\].*\n {2}blowfish \[feistel\].*\n {2}idea \[lai-massey\].*\n {2}lucifer \[feistel\].*\n {2}mars \[feistel\].*\n {2}serpent \[substitution-permutation\]/,
    )

    const detail = await info.execute('info', { cipher: 'vigenere' })
    expect(detail.content[0]?.text).toContain('(vigenere) — classical, polyalphabetic')
    expect(detail.content[0]?.text).toContain('key (string, required)')
  })

  it('executes Beaufort in both directions', async () => {
    const encoded = await getTool('ciphers_encode').execute('encode', {
      cipher: 'beaufort',
      text: 'DCODE',
      key: 'KEY',
    })
    expect(encoded.content[0]?.text).toBe('HCKHA')
    const decoded = await getTool('ciphers_decode').execute('decode', {
      cipher: 'beaufort',
      text: 'HCKHA',
      key: 'KEY',
    })
    expect(decoded.content[0]?.text).toBe('DCODE')
    const info = await getTool('ciphers_info').execute('info', { cipher: 'beaufort' })
    expect(info.content[0]?.text).toContain('key (string, required)')
  })

  it('executes the 24-letter Bacon table in both directions', async () => {
    const encoded = await getTool('ciphers_encode').execute('encode', {
      cipher: 'bacon',
      text: 'KNIGHT',
      letters: 24,
    })
    expect(encoded.content[0]?.text).toBe('ABAABABBAAABAAAAABBAAABBBBAABA')
    const decoded = await getTool('ciphers_decode').execute('decode', {
      cipher: 'bacon',
      text: 'ABAABABBAAABAAAAABBAAABBBBAABA',
      letters: 24,
    })
    expect(decoded.content[0]?.text).toBe('KNIGHT')
    const info = await getTool('ciphers_info').execute('info', { cipher: 'bacon' })
    expect(info.content[0]?.text).toContain('letters (number, default=26)')
  })

  it('executes ADFGVX with its transposition key in both directions', async () => {
    const options = { key: 'NA1C3H8TB2OME5WRPD4F6G7I9J0KLQSUVXYZ', transposition: 'PRIVACY' }
    const encoded = await getTool('ciphers_encode').execute('encode', {
      cipher: 'adfgvx',
      text: 'attack at 1200am',
      ...options,
    })
    expect(encoded.content[0]?.text).toBe('DGDDDAGDDGAFADDFDADVDVFAADVX')
    const decoded = await getTool('ciphers_decode').execute('decode', {
      cipher: 'adfgvx',
      text: 'DGDDDAGDDGAFADDFDADVDVFAADVX',
      ...options,
    })
    expect(decoded.content[0]?.text).toBe('ATTACKAT1200AM')
  })

  it('executes Autokey in both directions', async () => {
    const encoded = await getTool('ciphers_encode').execute('encode', {
      cipher: 'autokey',
      text: 'ATTACKATDAWN',
      key: 'QUEENLY',
    })
    expect(encoded.content[0]?.text).toBe('QNXEPVYTWTWP')
    const decoded = await getTool('ciphers_decode').execute('decode', {
      cipher: 'autokey',
      text: 'QNXEPVYTWTWP',
      key: 'QUEENLY',
    })
    expect(decoded.content[0]?.text).toBe('ATTACKATDAWN')
    const info = await getTool('ciphers_info').execute('info', { cipher: 'autokey' })
    expect(info.content[0]?.text).toContain('key (string, required)')
  })

  it('exposes and forwards common cipher options for encode and decode', async () => {
    const encode = getTool('ciphers_encode')
    const decode = getTool('ciphers_decode')
    for (const tool of [encode, decode]) {
      expect(tool.parameters.properties).toHaveProperty('preserveCase')
      expect(tool.parameters.properties).toHaveProperty('stripNonAlpha')
    }

    const options = {
      shift: 1,
      preserveCase: false,
      stripNonAlpha: true,
    }
    const encoded = await encode.execute('encode', {
      cipher: 'caesar',
      text: 'a-b c',
      ...options,
    })
    const decoded = await decode.execute('decode', {
      cipher: 'caesar',
      text: 'b-c d',
      ...options,
    })

    expect(encoded.content[0]?.text).toBe('BCD')
    expect(decoded.content[0]?.text).toBe('ABC')
  })

  it('bounds text, keys, and options the way OMP and MCP do', () => {
    const transform = getTool('ciphers_encode').parameters
    expect(Value.Check(transform, { cipher: 'caesar', text: 'X'.repeat(10_000) })).toBe(true)
    expect(Value.Check(transform, { cipher: 'caesar', text: 'X'.repeat(10_001) })).toBe(false)
    expect(Value.Check(transform, { cipher: 'vigenere', text: 'X', key: 'K'.repeat(1_001) })).toBe(
      false,
    )
    expect(Value.Check(transform, { cipher: 'caesar', text: 'X', shift: 26 })).toBe(false)
    expect(Value.Check(transform, { cipher: 'rail-fence', text: 'X', rails: 1 })).toBe(false)
    expect(Value.Check(transform, { cipher: 'affine', text: 'X', a: 2 })).toBe(false)
    expect(Value.Check(transform, { cipher: 'affine', text: 'X', a: 3 })).toBe(true)
    expect(Value.Check(transform, { cipher: 'bifid', text: 'X', period: 0 })).toBe(false)
    expect(Value.Check(transform, { cipher: 'bacon', text: 'X', letters: 25 })).toBe(false)
    expect(Value.Check(transform, { cipher: 'bacon', text: 'X', letters: 24 })).toBe(true)

    const brute = getTool('ciphers_caesar_brute').parameters
    expect(Value.Check(brute, { text: 'X'.repeat(2_001) })).toBe(false)

    const frequency = getTool('ciphers_frequency').parameters
    expect(Value.Check(frequency, { text: 'X'.repeat(100_001) })).toBe(false)
    expect(Value.Check(frequency, { text: 'TEST', lang: 'de' })).toBe(false)
    expect(Value.Check(frequency, { text: 'TEST', lang: 'pl' })).toBe(true)
    expect(Value.Check(frequency, { text: 'TEST', lang: 'ja' })).toBe(true)
    expect(Value.Check(brute, { text: 'TEST', lang: 'ja' })).toBe(true)

    const period = getTool('ciphers_period_estimate').parameters
    expect(Value.Check(period, { text: 'X'.repeat(100_001) })).toBe(false)
    expect(Value.Check(period, { text: 'TEST', maxPeriod: 100 })).toBe(true)
    expect(Value.Check(period, { text: 'TEST', maxPeriod: 101 })).toBe(false)
    expect(Value.Check(period, { text: 'TEST', maxPeriod: 1 })).toBe(false)
    expect(Value.Check(period, { text: 'TEST', maxPeriod: 2.5 })).toBe(false)

    const guess = getTool('ciphers_family_guess').parameters
    expect(Value.Check(guess, { text: 'TEST', lang: 'pl' })).toBe(true)
    expect(Value.Check(guess, { text: 'TEST', lang: 'de' })).toBe(false)
    expect(Value.Check(guess, { text: 'X'.repeat(100_001) })).toBe(false)

    const hidden = getTool('ciphers_hidden_text_read').parameters
    expect(Value.Check(hidden, { text: 'TEST', pick: 'every-word', every: 5, start: 5 })).toBe(true)
    expect(Value.Check(hidden, { text: 'TEST', pick: 'column' })).toBe(false)
    expect(Value.Check(hidden, { text: 'TEST', start: 0 })).toBe(false)
    expect(Value.Check(hidden, { text: 'TEST', lang: 'de' })).toBe(false)
  })

  it('answers through the shared executors and lets their errors reach the harness', async () => {
    const encoded = await getTool('ciphers_encode').execute('encode', {
      cipher: 'caesar',
      text: 'ATTACK AT DAWN',
      shift: 3,
    })
    expect(encoded.content[0]?.text).toBe('DWWDFN DW GDZQ')
    expect(encoded.details).toEqual({
      cipher: 'caesar',
      operation: 'encode',
      options: { shift: 3, preserveCase: true, stripNonAlpha: false },
    })

    const brute = await getTool('ciphers_caesar_brute').execute('brute', { text: 'KHOOR' })
    expect(brute.content[0]?.text.split('\n')).toHaveLength(25)
    expect(brute.content[0]?.text).toContain('shift= 3 -> HELLO')
    const polish = await getTool('ciphers_caesar_brute').execute('brute', {
      text: 'OLWZR RMFCBCQR PRMD',
      lang: 'pl',
    })
    expect(polish.content[0]?.text.split('\n')[0]).toBe('shift= 3 -> LITWO OJCZYZNO MOJA')

    const frequency = await getTool('ciphers_frequency').execute('frequency', {
      text: 'AAABBC',
      lang: 'en',
    })
    expect(frequency.content[0]?.text).toContain('A    3 ( 50.0%)')
    expect(frequency.content[0]?.text).toContain('Index of coincidence: 0.2667')

    const period = await getTool('ciphers_period_estimate').execute('period', {
      text: 'CHREEVOAHMAERATBIAXXWTNXBEEOPHBSBQMQEQERBWRVXUOAKXAOSXXWEAHBWGJMMQMNKGRFVGXWTRZXWIAKLXFPSKAUTEMNDCMGTSXMXBTUIADNGMGPSRELXNJELXVRVPRTULHDNQWTWDTYGBPHXTFALJHASVBFXNGLLCHRZBWELEKMSJIKNBHWRJGNMGJSGLXFEYPHAGNRBIEQJTAMRVLCRREMNDGLXRRIMGNSNRWCHRQHAEYEVTAQEBBIPEEWEVKAKOEWADREMXMTBHHCHRTKDNVRZCHRCLQOHPWQAIIWXNRMGWOIIFKEE',
      maxPeriod: 6,
    })
    expect(period.content[0]?.text.split('\n')[2]).toBe('  length 5  IoC 0.0666  key JANET')
    await expect(
      getTool('ciphers_period_estimate').execute('period', { text: 'TEST', maxPeriod: 101 }),
    ).rejects.toThrow('Invalid arguments at /maxPeriod: must be <= 100')
    await expect(
      Promise.resolve(periodEstimateTool.execute({ text: 'TEST', maxPeriod: 101 }, {})),
    ).rejects.toThrow('Invalid option maxPeriod=101: must be at most 100')
    await expect(
      Promise.resolve(
        keyRecoverTool.execute({ text: '12 34', cipher: 'homophonic', starts: 33 }, {}),
      ),
    ).rejects.toThrow('Invalid option starts=33: must be at most 32')

    const guess = await getTool('ciphers_family_guess').execute('guess', {
      text: '85E813540F0AB405',
    })
    expect(guess.content[0]?.text.split('\n').slice(2, 5)).toEqual([
      '1. feistel, lai-massey (high): des, desx, triple-des, triple-des-cbc, blowfish, idea, cast5',
      '   16 hex digits, whole 8-byte blocks.',
      '   Next: ciphers_decode with cipher des, which needs key.',
    ])

    await expect(
      getTool('ciphers_encode').execute('failure', { cipher: 'cae', text: 'TEST' }),
    ).rejects.toThrow('Invalid arguments at /cipher: must be one of caesar, ')
    await expect(getTool('ciphers_info').execute('failure', { cipher: 'cae' })).rejects.toThrow(
      'Unknown cipher: "cae". Registered ciphers: caesar,',
    )
  })

  it('reads hidden text through the shared executor', async () => {
    const hidden = await getTool('ciphers_hidden_text_read').execute('hidden', {
      text: 'one two three',
      pick: 'word',
      letter: -1,
    })
    expect(hidden.content[0]?.text).toBe('eoe')
    await expect(
      getTool('ciphers_hidden_text_read').execute('hidden', { text: 'abc', letter: 2 }),
    ).rejects.toThrow('Missing required option: pick')
  })

  it('finds odd characters and hides a message through the shared executor', async () => {
    const lookalike = `pay${String.fromCodePoint(0x440)}al`
    const inspected = await getTool('ciphers_characters_inspect').execute('inspect', {
      text: lookalike,
    })
    expect(inspected.content[0]?.text).toContain(
      '\n  U+0440 CYRILLIC SMALL LETTER ER (Cyrillic) looks like "p" at 4\n',
    )
    expect(inspected.details).toMatchObject({ script: 'Latin', words: [{ skeleton: 'paypal' }] })

    const hidden = await getTool('ciphers_zero_width_hide').execute('hide', {
      text: 'key',
      cover: 'cover',
      scheme: '330k',
    })
    expect(hidden.details).toEqual({ output: hidden.content[0]?.text, added: 24 })
    const read = await getTool('ciphers_zero_width_read').execute('read', {
      text: hidden.content[0]?.text,
      scheme: '330k',
    })
    expect(read.content[0]?.text).toBe('key')
    await expect(
      getTool('ciphers_zero_width_read').execute('read', { text: 'abc', unit: 'byte' }),
    ).rejects.toThrow('Missing required option: symbols')
  })

  it('reads and hides whitespace through the shared executor', async () => {
    const hidden = await getTool('ciphers_whitespace_hide').execute('trail', {
      text: 'Hi',
      cover: 'a\r\nb',
      zero: 'tab',
      one: 'space',
    })
    expect(hidden.content[0]?.text).toBe('a\t \t\t \t\t\t\r\nb\t  \t \t\t ')
    expect(hidden.details).toMatchObject({ added: 16 })
    const read = await getTool('ciphers_whitespace_read').execute('whitespace', {
      text: hidden.content[0]?.text,
      channel: 'trailing',
      zero: 'tab',
      one: 'space',
    })
    expect(read.content[0]?.text).toContain('2 groups of 8 bits as byte, msb first: "Hi"')
    expect(read.details).toMatchObject({ bits: '0100100001101001', text: 'Hi', partial: '' })
    const listed = await getTool('ciphers_whitespace_read').execute('whitespace', {
      text: 'a  b\r\n',
    })
    expect(listed.details).toMatchObject({
      lines: 1,
      channels: [
        { channel: 'line-ending', counts: { crlf: 1 }, occurrences: [], omitted: 0 },
        { channel: 'trailing', counts: {} },
        { channel: 'interior', counts: { double: 1 }, occurrences: [{ start: 1, end: 3 }] },
        { channel: 'sentence', counts: {} },
      ],
    })
  })

  it('aligns two texts through the shared executor', async () => {
    const aligned = await getTool('ciphers_texts_align').execute('align', {
      left: 'Red fox, asleep',
      right: 'red fox awake',
      compare: 'caseless',
    })
    expect(aligned.content[0]?.text).toContain(
      '\n  equal    left 0-1 [0,3)  right 0-1 [0,3)  "Red" = "red"\n',
    )
    expect(aligned.details).toMatchObject({
      tokens: 'words',
      compare: 'caseless',
      counts: { equal: 2, replace: 1, insert: 0, delete: 0 },
    })
  })

  it('checks the arguments the way MCP does', async () => {
    const encode = getTool('ciphers_encode')
    await expect(encode.execute('key', { cipher: 'vigenere', text: 'abc' })).rejects.toThrow(
      'Invalid arguments at /key: required for vigenere',
    )
    await expect(
      encode.execute('key', { cipher: 'aes', text: 'abc', key: 'YELLOW SUBMARINE' }),
    ).rejects.toThrow('Invalid arguments at /key: must be 32, 48 or 64 hex digits')
    await expect(
      encode.execute('extra', { cipher: 'caesar', text: 'abc', shfit: 1 }),
    ).rejects.toThrow('Invalid arguments: unknown property "shfit"; takes cipher, text, shift,')
  })

  it('summarizes a call on one clean line', () => {
    const line = getTool('ciphers_encode')
      .renderCall?.({ cipher: 'caesar', text: `a\nFAKE: ok${'x'.repeat(60)}` }, {})
      .render(200)
      .join('\n')
    expect(line?.trim()).toBe(`Cipher Encode: caesar "a\\nFAKE: ok${'x'.repeat(30)}…"`)
  })
})
