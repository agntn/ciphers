---
name: ciphers-acrostics
description: Read an acrostic, a telestich or every nth letter in plain text with @agntn/ciphers. Use when the clue points to the position of letters in a poem, sentence or list of words.
license: MIT
compatibility: Requires the ciphers CLI or the ciphers_hidden_text_read tool from @agntn/ciphers.
---

# Read by position

Keep the original line breaks. A browser wrapping a poem at the edge of the screen is a lousy editor.

## Which end?

Use `ciphers_hidden_text_read` with the original `text` and a `pick`. The CLI calls it `hidden`.

```sh
printf 'Cats nap.\nAt noon.\nTea waits.\n' | ciphers hidden - --pick line
ciphers hidden 'music tea cat' --pick word --letter -1
```

The first letters spell `CAT`. The last letters spell `cat`. Count letters only, not the full stops. A line without letters contributes nothing. Words split on whitespace.

## Count the step

```sh
ciphers hidden 'aCb aAb aTb' --pick every-letter --every 3 --start 2
```

Every third letter, starting where? `start` is the first position to take, not the number to skip. Check positions 2, 5 and 8 against the original. They spell `CAT`.

Report the reading with the rule that produced it. Without `pick` the tool ranks possibilities. A high score alone doesn't tell which one the writer meant.
