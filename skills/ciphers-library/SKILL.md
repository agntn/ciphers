---
name: ciphers-library
description: Integrate @agntn/ciphers in JavaScript or TypeScript. Use when choosing a cipher from user input, calling encode or decode in code, or handling an unknown cipher name or a bad option.
license: MIT
compatibility: Requires Node.js matching the package engines and @agntn/ciphers installed in the project.
---

# Call a cipher from code

Use the root import for text exercises. The package isn't audited. Keep sensitive data out of it.

## A label or a registry name?

Use `create()` for a name from `ciphers()`. For a label from a form, `resolveCipher()` handles case and spaces. `Rail Fence` works. `railfence` is still missing a fence post.

Run this as an ES module in the consuming project:

```js
import assert from 'node:assert/strict'
import { create, resolveCipher, UnknownCipherError } from '@agntn/ciphers'

const rail = resolveCipher('Rail Fence')
assert.equal(rail, create('rail-fence'))
assert.throws(() => resolveCipher('railfence'), UnknownCipherError)

const options = { rails: 2 }
const encoded = rail.encode('ABCD', options)
assert.equal(encoded.text, 'ACBD')
assert.equal(rail.decode(encoded.text, options).text, 'ABCD')
```

The registry caches instances. Pass options on each call. Feed `decode` the result's `text`, not the whole result object.

## Keep the error useful

Misspelled name? Catch `UnknownCipherError` and offer the names in `error.registered`. For `MissingOptionError` or `InvalidOptionError`, point to `error.option`. Let unexpected exceptions through rather than reporting every failure as a typo.
