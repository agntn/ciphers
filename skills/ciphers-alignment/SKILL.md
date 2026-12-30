---
name: ciphers-alignment
description: Compare two versions of a text with @agntn/ciphers. Use when a transcription changed, a repeated word went missing or a quote needs word or letter offsets in both originals.
license: MIT
compatibility: Requires the ciphers CLI or the ciphers_texts_align tool from @agntn/ciphers.
---

# Compare two copies

Pass the reference first and the copy second to `ciphers align`. The `ciphers_texts_align` tool calls them `left` and `right`. Keep both intact. Trimming leading spaces moves the offsets.

## Where did the comma go?

```sh
ciphers align 'Wait, please' 'Wait please'
ciphers align 'Wait, please' 'Wait please' --tokens whitespace
```

Both words match on the first pass. The comma never got a vote. With `--tokens whitespace`, `Wait,` stays in one piece. It differs from `Wait` in the copy, so the second pass reports one replacement.

For a spelling change, use `--tokens letters`. That skips digits too. For two ways of writing the same accent, use `--compare canonical`. An equal row with `exact: false` matched only after normalization.

## Repeated words

```sh
ciphers align 'go go' 'go' --json
```

Which `go` survived? Check `ambiguous` on the equal row. Either could have stayed. Report one deletion, not a claim about which word vanished.

Use `start` and `end` with `source.slice(start, end)` on the corresponding original. They're UTF-16 offsets. `from` and `to` count tokens instead. Neither end is inclusive.
