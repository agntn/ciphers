---
name: ciphers-classical
description: Encode or decode text with a named classical cipher and known settings using @agntn/ciphers. Use for a Caesar shift, Morse transcription or a classroom example that needs to match a given convention.
license: MIT
compatibility: Requires the ciphers CLI or the ciphers_info, ciphers_encode and ciphers_decode tools from @agntn/ciphers.
---

# Use a named cipher

For exercises, not secrets. Check the name and options with `ciphers_info` before calling `ciphers_encode` or `ciphers_decode`. A flag another cipher accepts can do absolutely nothing here.

## Same shift both ways

```sh
ciphers info caesar
ciphers encode caesar 'ABC XYZ' --shift 3
ciphers decode caesar 'DEF ABC' --shift 3
```

Check the wrap from `XYZ` to `ABC`. Decoding takes the same `shift`, not its negative. With the tool, pass `cipher: "caesar"`, `text: "DEF ABC"` and `shift: 3` to get `ABC XYZ` back.

## A dash is a letter too

```sh
ciphers decode morse -- '-.-. .- -'
printf '%s' '-' | ciphers decode morse -
```

The first call reads `CAT`. Just the `T`? A lone `-` in the text argument means stdin, so send the actual dash through the pipe.

When checking a published example, compare the encoded text with that example first. Two calls using the same wrong convention can agree perfectly.
