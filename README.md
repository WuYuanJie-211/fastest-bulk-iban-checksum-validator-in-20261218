# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/WuYuanJie-211/fastest-bulk-iban-checksum-validator-in-20261218/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/WuYuanJie-211/fastest-bulk-iban-checksum-validator-in-20261218/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates bulk IBAN candidates with the ISO 13616 mod-97 checksum, built
for least CPU time on make.fun's Node 22 grader.

## Contract

- Reads `/input/<id>.in` (one candidate IBAN per line) and writes
  `/output/<id>.out` with one answer per input line, in order.
- Each answer is `<CC> VALID` or `<CC> INVALID`, where `CC` is the first
  two characters after removing spaces and upper-casing; when those are
  not both ASCII letters the answer is `XX INVALID`.
- A line is valid when it is 15–34 characters long, matches
  `/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and the rearranged number (first four
  characters moved to the end, letters read as 10–35) is 1 mod 97.
- Empty lines and lines of spaces only still get an answer (`XX INVALID`).

## How it runs fast

- One pass over the raw input bytes, a line at a time: a native
  `indexOf` finds each line end, so the inner loop never tests for
  the line feed and a settled line is left behind by breaking out.
  Spaces are skipped, and one 256-entry table packs each byte's
  class and decimal contribution (640 + digit, 6400 + letter value)
  while a second folds `a`–`z` to `A`–`Z`, so no line is ever
  materialised as a string and the hot loop runs without range
  checks.
- The first four characters (two letters, two digits) are read
  unrolled and held as plain values, folded in at the end of the
  line; the body then runs without position branches, taking two
  digits at a time when they stand together.
- The mod-97 accumulation runs on the rearranged order directly: the
  running value grows digit by digit (×10 per digit, ×100 per letter) and
  is reduced mod 97 only past 8e13, keeping every intermediate an exact
  integer — no BigInt anywhere.
- Answers go into a single preallocated buffer, at most 11 bytes a line.

## Run

```sh
node main.ts
```

`main.ts` is the entry the grader runs; it loads `main.mjs`, where the
validator lives. With no input directory mounted, the program answers
standard input on standard output, which is handy for a quick smoke test:

```sh
printf 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n' | node main.ts
# GB VALID
# DE INVALID
# XX INVALID
```

## License

MIT — see `LICENSE`.
