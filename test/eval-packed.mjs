#!/usr/bin/env node
// Packed-package smoke test for the published CLI and the Pi and OMP extensions.
//
// Unit tests import the library from src/, so none of them touch the tarball npm
// installs. `bin` points at dist/cli.mjs, and that file only works as a command
// when the build keeps its shebang and its executable bit. Drop either one and
// the kernel refuses the file, the shell fallback reads a JavaScript bundle as a
// shell script, and `ciphers --help` never reaches Node. The extensions ship as
// TypeScript source that the host loads from the install, so a file they import
// that `files` leaves out breaks them while every other check stays green.
//
// `mcp` runs from every layout it can meet: the tarball's bin serves its bundle,
// while the checkout's own dist/cli.mjs serves src/, so a local server takes a
// change on restart, and so does a copy without devDependencies. CIPHERS_DIST=1
// and a copy under node_modules keep the bundle.
//
// POSIX only. Windows installs the bin as a generated .cmd shim, so neither the
// shebang nor the execute bit decides anything there.
//
// Run: pnpm test:packed

import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { DefaultPackageManager, SettingsManager, loadSkills } from '@earendil-works/pi-coding-agent'
import { register } from 'tsx/esm/api'

if (process.platform === 'win32') {
  console.log('Skipped on Windows, where npm installs the bin as a .cmd shim')
  process.exit(0)
}

const root = path.resolve(import.meta.dirname, '..')

/**
 * Run a command from the repository root.
 *
 * @param {string} command - Executable path or name.
 * @param {readonly string[]} args - Command arguments.
 * @returns {string} Captured standard output.
 */
function run(command, args) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, CI: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  })
}

/**
 * Run `mcp` from a built bin under the load hook. stdin is closed at once, so the
 * server ends on EOF. An inherited CIPHERS_DIST is dropped, so only `environment`
 * sets it. The hook writes its report to a temporary file, not to the piped stderr.
 *
 * @param {string} binPath - The bin file.
 * @param {Readonly<Record<string, string>>} [environment] - Extra variables for the child.
 * @returns {Promise<string[]>} Every module URL the run loaded.
 */
async function runMcp(binPath, environment = {}) {
  const hook = pathToFileURL(path.join(root, 'test/record-loads.ts')).href
  const report = path.join(await mkdtemp(path.join(tmpdir(), 'ciphers-loads-')), 'loaded.json')
  const { CIPHERS_DIST: _inherited, ...inherited } = process.env
  try {
    /** @type {Promise<void>} */
    const exited = new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        ['--import', hook, binPath, 'mcp'],
        {
          cwd: root,
          encoding: 'utf8',
          env: { ...inherited, ...environment, CIPHERS_RECORD_LOADS: report },
          timeout: 60_000,
        },
        (error) => (error ? reject(error) : resolve()),
      )
      child.stdin?.end()
    })
    await exited
    /** @type {string} */
    let recorded
    try {
      recorded = await readFile(report, 'utf8')
    } catch (error) {
      throw new Error(`the load hook wrote no report for ${binPath} mcp`, { cause: error })
    }
    /** @type {unknown} */
    const urls = JSON.parse(recorded)
    assert.ok(Array.isArray(urls), `the load hook reported something other than a list`)
    return urls.map(String)
  } finally {
    await rm(path.dirname(report), { recursive: true, force: true })
  }
}

/**
 * Copy what a checkout holds into `directory`, so its `dist/cli.mjs` can run from there.
 *
 * @param {string} directory - Target directory.
 * @returns {Promise<void>}
 */
async function copyCheckout(directory) {
  for (const entry of ['dist', 'src', 'extensions', 'package.json']) {
    await cp(path.join(root, entry), path.join(directory, entry), { recursive: true })
  }
}

// Unpacking inside the checkout lets the packed CLI resolve its dependencies
// from the repository's node_modules, so the test needs no registry install.
const temporaryRoot = await mkdtemp(path.join(root, '.ciphers-packed-test-'))
try {
  // pnpm pack runs prepack, so the tarball always carries a fresh build.
  const tarball = path.join(temporaryRoot, 'ciphers.tgz')
  run('pnpm', ['pack', '--out', tarball])
  run('tar', ['-xzf', tarball, '-C', temporaryRoot])

  const packageRoot = path.join(temporaryRoot, 'package')
  const maps = (await readdir(packageRoot, { recursive: true })).filter((file) =>
    file.endsWith('.map'),
  )
  assert.deepEqual(maps, [], `obuild's remove-comments points these maps at the wrong lines`)
  /** @type {unknown} */
  const manifest = JSON.parse(await readFile(path.join(packageRoot, 'package.json'), 'utf8'))
  assert.ok(
    typeof manifest === 'object' && manifest !== null,
    'packed package.json is not an object',
  )
  assert.ok(
    'name' in manifest && typeof manifest.name === 'string',
    'packed package.json has no name',
  )
  assert.ok(
    'version' in manifest && typeof manifest.version === 'string',
    'packed package.json has no version',
  )
  /** npm publishes this tarball, and npm would ship a `catalog:` spec as is. */
  const specs = ['dependencies', 'devDependencies', 'peerDependencies'].flatMap((field) =>
    Object.values(/** @type {Record<string, Record<string, string>>} */ (manifest)[field] ?? {}),
  )
  assert.deepEqual(
    specs.filter((spec) => spec.startsWith('catalog:')),
    [],
    'pnpm pack left catalog: specs in the packed package.json',
  )
  assert.ok('bin' in manifest && typeof manifest.bin === 'object' && manifest.bin !== null)
  assert.ok(
    'ciphers' in manifest.bin && typeof manifest.bin.ciphers === 'string',
    'packed package.json declares no ciphers bin',
  )
  const binEntry = manifest.bin.ciphers
  const binPath = path.join(packageRoot, binEntry)

  // Both checks run before the CLI does. On a regression the executable would be
  // handed to /bin/sh, which reads every `import` line as ImageMagick's import
  // and grabs the mouse until the timeout kills it.
  const source = await readFile(binPath, 'utf8')
  assert.match(source, /^#!\/usr\/bin\/env node\n/, `${binEntry} lost its shebang`)
  const { mode } = await stat(binPath)
  assert.ok(mode & 0o111, `${binEntry} is not executable, mode ${(mode & 0o777).toString(8)}`)

  // Run the file itself, the way npm's bin symlink does, not through node.
  const encoded = run(binPath, ['encode', 'caesar', 'HELLO', '--shift', '3'])
  assert.equal(encoded.trim(), 'KHOOR')
  const decoded = run(binPath, ['decode', 'caesar', 'KHOOR', '--shift', '3'])
  assert.equal(decoded.trim(), 'HELLO')

  // The AI SDK subpath through the packed exports map, not through src/.
  const aiEntry = /** @type {{ exports?: Record<string, { import?: string }> }} */ (manifest)
    .exports?.['./ai']?.import
  assert.ok(aiEntry, 'packed package.json exports no ./ai')
  /**
   * @param {string} entry - The `./ai` file inside the unpacked package.
   * @returns {Promise<{ ciphersAiTools: Record<string, { execute: (input: object, options: object) => Promise<{ text: string }> }> }>} The module.
   */
  const aiModule = (entry) => import(pathToFileURL(path.join(packageRoot, entry)).href)
  const { ciphersAiTools } = await aiModule(aiEntry)
  assert.equal(Object.keys(ciphersAiTools).length, 17, 'the packed ./ai lost a tool')
  const aiEncoded = await ciphersAiTools.ciphers_encode?.execute(
    { cipher: 'caesar', text: 'HELLO', shift: 3 },
    { toolCallId: 'packed', messages: [], context: {} },
  )
  assert.equal(aiEncoded?.text, 'KHOOR')

  assert.equal(run(binPath, ['encode', 'beaufort', 'DCODE', '--key', 'KEY']).trim(), 'HCKHA')
  assert.equal(
    run(binPath, ['encode', 'autokey', 'ATTACKATDAWN', '--key', 'QUEENLY']).trim(),
    'QNXEPVYTWTWP',
  )
  assert.equal(
    run(binPath, ['decode', 'autokey', 'QNXEPVYTWTWP', '--key', 'QUEENLY']).trim(),
    'ATTACKATDAWN',
  )
  assert.equal(run(binPath, ['decode', 'beaufort', 'HCKHA', '--key', 'KEY']).trim(), 'DCODE')
  const aesKey = '2b7e151628aed2a6abf7158809cf4f3c'
  assert.equal(
    run(binPath, ['encode', 'aes', 'ATTACK AT DAWN', '--key', aesKey]).trim(),
    'bef12e48d0f1739d732326cbecbef389',
  )
  assert.equal(
    run(binPath, ['decode', 'aes', 'bef12e48d0f1739d732326cbecbef389', '--key', aesKey]).trim(),
    'ATTACK AT DAWN',
  )
  const cbcIv = '000102030405060708090a0b0c0d0e0f'
  assert.equal(
    run(binPath, ['encode', 'aes-cbc', 'ATTACK AT DAWN', '--key', aesKey, '--iv', cbcIv]).trim(),
    '9bae05a967f1cf1d7d3601f7ef8b4d79',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-cbc',
      '9bae05a967f1cf1d7d3601f7ef8b4d79',
      '--key',
      aesKey,
      '--iv',
      cbcIv,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, [
      'encode',
      'aes-cfb',
      'ATTACK AT DAWN',
      '--key',
      aesKey,
      '--iv',
      cbcIv,
      '--segment',
      '8',
    ]).trim(),
    '11585d087981d10c0863f5b2c8dd',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-cfb',
      '11585d087981d10c0863f5b2c8dd',
      '--key',
      aesKey,
      '--iv',
      cbcIv,
      '--segment',
      '8',
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const ofbIv = 'f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff'
  assert.equal(
    run(binPath, ['encode', 'aes-ofb', 'ATTACK AT DAWN', '--key', aesKey, '--iv', ofbIv]).trim(),
    'add88b32db2b5cf1a6f25234bdd0',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-ofb',
      'add88b32db2b5cf1a6f25234bdd0',
      '--key',
      aesKey,
      '--iv',
      ofbIv,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, [
      'encode',
      'aes-ctr',
      'ATTACK AT DAWN',
      '--key',
      aesKey,
      '--iv',
      'f'.repeat(32),
    ]).trim(),
    'cba6d24001bca6b55d10385b6830',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-ctr',
      'cba6d24001bca6b55d10385b6830',
      '--key',
      aesKey,
      '--iv',
      'f'.repeat(32),
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const ccmArgs = ['--key', aesKey, '--nonce', '000102030405060708090a0b', '--tag-length', '64']
  assert.equal(
    run(binPath, ['encode', 'aes-ccm', 'ATTACK AT DAWN', ...ccmArgs]).trim(),
    '9038dc3aa03594330d2d4dca3cb98449c5e413b366ac',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-ccm',
      '9038dc3aa03594330d2d4dca3cb98449c5e413b366ac',
      ...ccmArgs,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const ocbArgs = ['--key', aesKey, '--nonce', '000102030405060708090a0b', '--tag-length', '64']
  assert.equal(
    run(binPath, ['encode', 'aes-ocb', 'ATTACK AT DAWN', ...ocbArgs]).trim(),
    '006442d918150ca6a4daf6903e6b6141a3b9b9a68fe8',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-ocb',
      '006442d918150ca6a4daf6903e6b6141a3b9b9a68fe8',
      ...ocbArgs,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const lrwKey = '4562ac25f828176d4c268414b5680185258e2a05e73e9d03ee5a830ccc094c87'
  assert.equal(
    run(binPath, [
      'encode',
      'aes-lrw',
      'ATTACK AT DAWN',
      '--key',
      lrwKey,
      '--tweak',
      '200000000',
    ]).trim(),
    'f319a072c39498a1e0c6c8213de2facc',
  )
  assert.equal(
    run(binPath, ['decode', 'aes-lrw', '1b3e1004e52c450fda5b2bca03bca338', '--key', lrwKey]).trim(),
    'ATTACK AT DAWN',
  )
  const xtsKey = '2718281828459045235360287471352631415926535897932384626433832795'
  assert.equal(
    run(binPath, [
      'encode',
      'aes-xts',
      'ATTACK AT DAWN FROM THE NORTH',
      '--key',
      xtsKey,
      '--tweak',
      '5',
    ]).trim(),
    '1595ed5d615365828e75081606ce0e5c05844b6b4656b7594ebd1f24e6',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-xts',
      '22c74dbe484d5edba8907fa4eefece6d92beab33360246d4558612bf56',
      '--key',
      xtsKey,
    ]).trim(),
    'ATTACK AT DAWN FROM THE NORTH',
  )
  const macKey = '2b7e151628aed2a6abf7158809cf4f3c'
  const signed = '41545441434b204154204441574e1efa905609cc69e415825c40f80501e8'
  assert.equal(
    run(binPath, ['encode', 'aes-cbc-mac', 'ATTACK AT DAWN', '--key', macKey]).trim(),
    signed,
  )
  assert.equal(
    run(binPath, ['decode', 'aes-cbc-mac', signed, '--key', macKey]).trim(),
    'ATTACK AT DAWN',
  )
  const desKey = '0123456789abcdef'
  assert.equal(
    run(binPath, ['encode', 'des', 'ATTACK AT DAWN', '--key', desKey]).trim(),
    '66e43480bc9810be67812271f1ee04a0',
  )
  assert.equal(
    run(binPath, ['decode', 'des', '66e43480bc9810be67812271f1ee04a0', '--key', desKey]).trim(),
    'ATTACK AT DAWN',
  )
  const desxKey = '0123456789abcdeff0e1d2c3b4a596871122334455667788'
  assert.equal(
    run(binPath, ['encode', 'desx', 'ATTACK AT DAWN', '--key', desxKey]).trim(),
    'e66c99d05c13ecf7cb70b505d3d77a8e',
  )
  assert.equal(
    run(binPath, ['decode', 'desx', 'e66c99d05c13ecf7cb70b505d3d77a8e', '--key', desxKey]).trim(),
    'ATTACK AT DAWN',
  )
  const tripleDesKey = '0123456789abcdef23456789abcdef01456789abcdef0123'
  assert.equal(
    run(binPath, ['encode', 'triple-des', 'ATTACK AT DAWN', '--key', tripleDesKey]).trim(),
    'a1a3679052607883b30ef4b95156ff29',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'triple-des',
      'a1a3679052607883b30ef4b95156ff29',
      '--key',
      tripleDesKey,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const rijndaelKey = '2b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfe'
  const rijndaelText = '4e0085db1697ce5f34911401d53bc05637a158856ca148bb212050ebfd20d208'
  assert.equal(
    run(binPath, [
      'encode',
      'rijndael',
      'ATTACK AT DAWN',
      '--key',
      rijndaelKey,
      '--block-size',
      '256',
    ]).trim(),
    rijndaelText,
  )
  assert.equal(
    run(binPath, [
      'decode',
      'rijndael',
      rijndaelText,
      '--key',
      rijndaelKey,
      '--block-size',
      '256',
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const tripleDesIv = '0001020304050607'
  assert.equal(
    run(binPath, [
      'encode',
      'triple-des-cbc',
      'ATTACK AT DAWN',
      '--key',
      tripleDesKey,
      '--iv',
      tripleDesIv,
    ]).trim(),
    '00b5ad5bd633b1c564e7e3a858c7d8fb',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'triple-des-cbc',
      '00b5ad5bd633b1c564e7e3a858c7d8fb',
      '--key',
      tripleDesKey,
      '--iv',
      tripleDesIv,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const blowfishKey = '0123456789abcdeff0e1d2c3b4a59687'
  assert.equal(
    run(binPath, ['encode', 'blowfish', 'ATTACK AT DAWN', '--key', blowfishKey]).trim(),
    '9e16058420b1546315051882f350a136',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'blowfish',
      '9e16058420b1546315051882f350a136',
      '--key',
      blowfishKey,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const ideaKey = '00010002000300040005000600070008'
  assert.equal(
    run(binPath, ['encode', 'idea', 'ATTACK AT DAWN', '--key', ideaKey]).trim(),
    '1e79aa86c8a1f33bd0182e2668bd0bf6',
  )
  assert.equal(
    run(binPath, ['decode', 'idea', '1e79aa86c8a1f33bd0182e2668bd0bf6', '--key', ideaKey]).trim(),
    'ATTACK AT DAWN',
  )
  const luciferKey = '0123456789abcdeffedcba9876543210'
  assert.equal(
    run(binPath, ['encode', 'lucifer', 'ATTACK AT DAWN', '--key', luciferKey]).trim(),
    '3511c560cf11d61ec299417602e29bc5',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'lucifer',
      '3511c560cf11d61ec299417602e29bc5',
      '--key',
      luciferKey,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const marsKey = '0123456789abcdeffedcba9876543210'
  assert.equal(
    run(binPath, ['encode', 'mars', 'ATTACK AT DAWN', '--key', marsKey]).trim(),
    'de839bee915b8cd4fc0243d93c4cae4b',
  )
  assert.equal(
    run(binPath, ['decode', 'mars', 'de839bee915b8cd4fc0243d93c4cae4b', '--key', marsKey]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, ['encode', 'serpent', 'ATTACK AT DAWN', '--key', marsKey]).trim(),
    '33bd9b4c6955d0e186249aeca8b19dbf',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'serpent',
      '33bd9b4c6955d0e186249aeca8b19dbf',
      '--key',
      marsKey,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const wide = ['--key', 'secret', '--key-length', '1024', '--iterations', '10000']
  assert.equal(
    run(binPath, [
      'encode',
      'aes-passphrase',
      'ATTACK AT DAWN',
      ...wide,
      '--salt',
      '0123456789abcdef',
    ]).trim(),
    'U2FsdGVkX18BI0VniavN7/GNI6WzbZKfYzF61Y37l9k=',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'aes-passphrase',
      'U2FsdGVkX18BI0VniavN7/GNI6WzbZKfYzF61Y37l9k=',
      ...wide,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  const rabbitKey = '23c2731e8b5469fd8dabb5bc592a0f3a'
  const rabbitFlags = ['--key', rabbitKey, '--iv', '712906405ef03201', '--endian', 'little']
  assert.equal(
    run(binPath, ['encode', 'rabbit', 'Rabbit stream cipher test', ...rabbitFlags]).trim(),
    '1ae2d4edcf9b6063b00fd6fda0b223aded157e77031cf0440b',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'rabbit',
      '1ae2d4edcf9b6063b00fd6fda0b223aded157e77031cf0440b',
      ...rabbitFlags,
    ]).trim(),
    'Rabbit stream cipher test',
  )
  assert.equal(
    run(binPath, [
      'encode',
      'cast5',
      'ATTACK AT DAWN',
      '--key',
      '0123456712345678234567893456789a',
    ]).trim(),
    '585e13962a59ed5274e0ab1bdcde47a3',
  )
  assert.equal(
    run(binPath, ['encode', 'camellia', 'ATTACK AT DAWN', '--key', marsKey]).trim(),
    '4fd50f17717460459c4924d6c54d4881',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'camellia',
      '4fd50f17717460459c4924d6c54d4881',
      '--key',
      marsKey,
    ]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, ['encode', 'aria', 'ATTACK AT DAWN', '--key', marsKey]).trim(),
    'e372f8a14e6654bc1f325283f65fea91',
  )
  assert.equal(
    run(binPath, ['decode', 'aria', 'e372f8a14e6654bc1f325283f65fea91', '--key', marsKey]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, ['encode', 'sm4', 'ATTACK AT DAWN', '--key', marsKey]).trim(),
    '47dea04afc3c7e332fcac11987a2ec6e',
  )
  assert.equal(
    run(binPath, ['decode', 'sm4', '47dea04afc3c7e332fcac11987a2ec6e', '--key', marsKey]).trim(),
    'ATTACK AT DAWN',
  )
  {
    const armor = run(binPath, [
      'encode',
      'openpgp',
      'Attack at dawn',
      '--key',
      'k',
      '--algorithm',
      'cast5',
      '--count',
      '1024',
    ])
    assert.match(armor, /^-----BEGIN PGP MESSAGE-----\n/)
    assert.equal(
      run(binPath, ['decode', 'openpgp', '--key', 'k', '--', armor]).trim(),
      'Attack at dawn',
    )
  }
  assert.equal(
    run(binPath, ['encode', 'rc4', 'Attack at dawn', '--key', '536563726574']).trim(),
    '45a01f645fc35b383552544b9bf5',
  )
  assert.equal(
    run(binPath, ['decode', 'rc4', '45a01f645fc35b383552544b9bf5', '--key', '536563726574']).trim(),
    'Attack at dawn',
  )
  assert.equal(
    run(binPath, [
      'encode',
      'xor',
      "Burning 'em, if you ain't quick and nimble",
      '--key',
      '494345',
    ]).trim(),
    '0b3637272a2b2e63622c2e69692a23693a2a3c6324202d623d63343c2a26226324272765272a282b2f20',
  )
  assert.equal(
    run(binPath, ['decode', 'xor', '00ff80', '--key', 'ff', '--bytes', 'hex']).trim(),
    'ff007f',
  )
  const chachaKey = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f'
  assert.equal(
    run(binPath, [
      'encode',
      'chacha20',
      'ATTACK AT DAWN',
      '--key',
      chachaKey,
      '--nonce',
      '000000000000004a00000000',
      '--counter',
      '1',
    ]).trim(),
    '631b05b20350f9a07bfe632eef2d',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'chacha20-poly1305',
      '08b82563520a4c81cdc90976213ccdabbd7363a02df0262f5ad3936c7d87',
      '--key',
      chachaKey,
      '--nonce',
      '070000004041424344454647',
      '--aad',
      '46524f4d3a2048512e',
    ]).trim(),
    'ATTACK AT DAWN',
  )
  assert.equal(
    run(binPath, [
      'encode',
      'salsa20',
      '00'.repeat(16),
      '--key',
      '80000000000000000000000000000000',
      '--nonce',
      '0000000000000000',
      '--bytes',
      'hex',
    ]).trim(),
    '4dfa5e481da23ea09a31022050859936',
  )
  assert.equal(
    run(binPath, ['decode', 'rc4', '00ff80aa', '--key', '0102030405', '--bytes', 'hex']).trim(),
    'b2c6e3af',
  )
  assert.equal(
    run(binPath, ['encode', 'bacon', 'KNIGHT', '--letters', '24']).trim(),
    'ABAABABBAAABAAAAABBAAABBBBAABA',
  )
  assert.equal(
    run(binPath, ['decode', 'bacon', 'ABAABABBAAABAAAAABBAAABBBBAABA', '--letters', '24']).trim(),
    'KNIGHT',
  )
  assert.equal(
    run(binPath, [
      'decode',
      'adfgvx',
      'DXXV GDAD DAAX DVDX VFGV GFAD DVVD',
      '--key',
      '147 regiment',
      '--transposition',
      'privacy',
    ]).trim(),
    'ATTACKAT1200AM',
  )

  // `files` decides what ships. Docs, tests and repo config stay in the checkout.
  assert.deepEqual((await readdir(packageRoot)).sort(), [
    'LICENSE',
    'README.md',
    'dist',
    'extensions',
    'package.json',
    'skills',
  ])

  const manager = new DefaultPackageManager({
    cwd: temporaryRoot,
    agentDir: temporaryRoot,
    settingsManager: SettingsManager.inMemory(),
  })
  const resources = await manager.resolveExtensionSources([packageRoot])
  const { skills, diagnostics } = loadSkills({
    cwd: temporaryRoot,
    agentDir: temporaryRoot,
    includeDefaults: false,
    skillPaths: resources.skills.filter((skill) => skill.enabled).map((skill) => skill.path),
  })
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(skills.map((skill) => skill.name).sort(), [
    'ciphers-acrostics',
    'ciphers-alignment',
    'ciphers-classical',
    'ciphers-library',
    'ciphers-unicode',
  ])
  for (const skill of skills) {
    assert.equal(skill.filePath, path.join(packageRoot, 'skills', skill.name, 'SKILL.md'))
  }

  // tsx stands in for the host's loader. Its namespaced tsImport() fails on
  // node: builtins under Node 26, so the loader is registered for the two
  // imports and removed again. With no src/ in the tarball, the extensions load
  // the tools from this package's own dist.
  const unregister = register()
  /**
   * @param {string} host - Extension directory under extensions/.
   * @returns {Promise<{ default: (api: object) => Promise<void> }>} The extension module.
   */
  const extension = (host) =>
    import(pathToFileURL(path.join(packageRoot, `extensions/${host}/ciphers.ts`)).href)
  const omp = await extension('omp')
  const pi = await extension('pi')
  await unregister()
  /**
   * Compiled OMP's `Type.Unsafe`, which validates the JSON Schema and emits it unchanged.
   *
   * @param {object} schema - The tool's JSON Schema.
   * @returns {object} The same schema.
   */
  const unsafe = (schema) => schema
  /** @type {[string, (api: object) => Promise<void>, object][]} */
  const hosts = [
    [
      'omp',
      omp.default,
      {
        typebox: { Type: { Unsafe: unsafe } },
      },
    ],
    ['pi', pi.default, {}],
  ]
  for (const [host, extensionEntry, api] of hosts) {
    /** @typedef {{ name: string, execute(id: string, params: object): Promise<{ content: { text: string }[] }> }} PackedTool */
    /** @type {Map<string, Readonly<PackedTool>>} */
    const tools = new Map()
    await extensionEntry({
      ...api,
      /** @param {Readonly<PackedTool>} tool - Tool the extension registers. */
      registerTool: (tool) => {
        tools.set(tool.name, tool)
      },
    })
    const encode = tools.get('ciphers_encode')
    assert.ok(encode, `${host} extension registered no ciphers_encode`)
    const result = await encode.execute('packed', { cipher: 'caesar', text: 'HELLO', shift: 3 })
    assert.equal(result.content[0]?.text, 'KHOOR', `${host} extension`)
  }

  /** No src/ in the tarball, so its mcp is the one runCli starts over the bundled tools. */
  const packedUrls = await runMcp(binPath)
  assert.ok(
    packedUrls.includes(pathToFileURL(binPath).href) &&
      !packedUrls.includes(pathToFileURL(path.join(path.dirname(binPath), 'mcp.mjs')).href) &&
      packedUrls.some((url) => url.includes('/node_modules/@modelcontextprotocol/server/')),
    'the packed mcp serves the bundle',
  )

  // pnpm pack rebuilt the checkout's own dist, and that bin serves src/.
  const checkoutBin = path.join(root, 'dist/cli.mjs')
  const sourceUrl = pathToFileURL(path.join(root, 'src/')).href
  assert.ok(
    (await runMcp(checkoutBin)).includes(`${sourceUrl}mcp.ts`),
    "the checkout's mcp serves src/mcp.ts",
  )
  assert.deepEqual(
    (await runMcp(checkoutBin, { CIPHERS_DIST: '1' })).filter((url) => url.startsWith(sourceUrl)),
    [],
    'mcp under CIPHERS_DIST=1 keeps the bundle',
  )

  // Node refuses to strip types under node_modules.
  const cache = path.join(root, 'node_modules/.cache')
  await mkdir(cache, { recursive: true })
  const installed = await mkdtemp(path.join(cache, 'ciphers-bin-'))
  // The server's source imports production dependencies only.
  const production = await mkdtemp(path.join(tmpdir(), 'ciphers-prod-'))
  try {
    await copyCheckout(installed)
    assert.deepEqual(
      (await runMcp(path.join(installed, 'dist/cli.mjs'))).filter((url) =>
        url.startsWith(pathToFileURL(path.join(installed, 'src/')).href),
      ),
      [],
      'mcp under node_modules keeps the bundle',
    )

    await copyCheckout(production)
    assert.ok(
      'dependencies' in manifest && typeof manifest.dependencies === 'object',
      'packed package.json has no dependencies',
    )
    const dependencies = Object.keys(manifest.dependencies ?? {})
    assert.ok(!dependencies.includes('typebox'), 'typebox became a production dependency')
    for (const name of dependencies) {
      await mkdir(path.join(production, 'node_modules', name, '..'), { recursive: true })
      await symlink(
        path.join(root, 'node_modules', name),
        path.join(production, 'node_modules', name),
      )
    }
    assert.ok(
      (await runMcp(path.join(production, 'dist/cli.mjs'))).includes(
        pathToFileURL(path.join(production, 'src/mcp.ts')).href,
      ),
      'mcp without devDependencies serves src/mcp.ts',
    )
  } finally {
    await rm(installed, { recursive: true, force: true })
    await rm(production, { recursive: true, force: true })
  }

  console.log(
    `Packed ${manifest.name}@${manifest.version} ran ${binEntry} as a command, loaded both extensions and served mcp from every layout`,
  )
} finally {
  await rm(temporaryRoot, { recursive: true, force: true })
}
