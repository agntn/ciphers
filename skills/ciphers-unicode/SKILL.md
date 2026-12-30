---
name: ciphers-unicode
description: Inspect copied text with @agntn/ciphers when it looks right but won't match. Use for mixed scripts, lookalike letters, invisible Unicode characters, stray tabs or changed line endings.
license: MIT
compatibility: Requires the ciphers CLI or the ciphers_characters_inspect and ciphers_whitespace_read tools from @agntn/ciphers. The first example uses Node.js to spell out invisible characters.
---

# Find the difference nobody can see

Inspect the original before normalizing it. Retyping a suspicious word is a great way to fix it by accident.

## Looks like code

```sh
node -e 'process.stdout.write("c\u043Ede\u200B")' | ciphers inspect - --script Latin
```

Check for Cyrillic `U+043E` at position 2 and a zero-width space `U+200B` at 5. `ciphers_characters_inspect` counts code points from 1. Set `script` when the expected script is known. A short sample can have the wrong majority.

Same skeleton? The words may still differ. Don't replace the original with it. Even `m` can turn into `rn`.

## Just spaces?

```sh
printf 'one  two\r\nthree\t\n' | ciphers whitespace -
```

Use `ciphers_whitespace_read` for ordinary spaces, tabs and line endings. Look for the double gap, the trailing tab and both CRLF and LF. Pipe the file directly. Shell command substitution strips trailing newlines.

Report the character or gap, its position and the unit. Whitespace spans count UTF-16 units from 0 and exclude the end. They aren't the positions from `inspect`.
