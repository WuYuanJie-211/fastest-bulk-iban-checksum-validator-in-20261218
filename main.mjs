// Fastest Bulk IBAN Checksum Validator.
//
// Reads every <id>.in file in the input directory (one candidate IBAN per
// line) and writes <id>.out with one answer line per input line:
// '<CC> VALID', '<CC> INVALID', or 'XX INVALID' when the line has fewer
// than two leading ASCII letters once spaces are removed and letters are
// upper-cased.
//
// The whole input is scanned once as raw bytes. Spaces are skipped, and
// three 256-entry tables classify every byte (digit, letter, or other),
// give the decimal value it contributes, and fold a-z to A-Z, so no
// per-line string is ever built and the hot loop needs no range checks.
// The ISO 13616 check runs on the rearranged number (characters from
// position 4 on, then the first four) without BigInt: each digit extends
// the running value by one decimal digit, each letter by two, and the
// value is reduced mod 97 only when it grows past 1e13, which keeps every
// intermediate an exact integer below 2^53. Lines already known to be
// invalid (bad pattern, too long, no leading letter pair) skip straight
// to the next line feed. Answers are written into one preallocated
// buffer, eleven bytes per line at most.

import { readdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';

const IN_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// MUL[b]: 10 for a digit, 100 for a letter (either case), 0 otherwise.
// DV[b]: the decimal value the byte contributes (a digit, or a letter
// read as 10-35). UP[b]: the upper-case byte for a letter, else b.
const MUL = new Int8Array(256);
const DV = new Int8Array(256);
const UP = new Uint8Array(256);
for (let b = 0; b < 256; b++) UP[b] = b;
for (let b = 48; b <= 57; b++) { MUL[b] = 10; DV[b] = b - 48; }
for (let b = 65; b <= 90; b++) { MUL[b] = 100; DV[b] = b - 55; }
for (let b = 97; b <= 122; b++) { MUL[b] = 100; DV[b] = b - 87; UP[b] = b - 32; }

function solve(buf) {
  const len = buf.length;

  // The output buffer is sized by the input length instead of a
  // line-counting pre-pass: every line occupies at least one input
  // byte, so (len + 1) * 11 always covers eleven answer bytes per
  // line, and the untouched tail costs no page faults.
  const out = Buffer.allocUnsafe((len + 1) * 11);
  let o = 0;
  let i = 0;

  while (i < len) {
    // Per-line state. n counts characters (spaces excluded); c0/c1 hold
    // the first two characters as upper-case bytes, -1 while unseen and
    // -2 when the character is not an ASCII letter. f0..f3 keep the
    // decimal expansion of the first four characters as (multiplier,
    // value) pairs so they can be folded in after the rest.
    let n = 0;
    let c0 = -1;
    let c1 = -1;
    let bad = false;
    let rem = 0;
    let f0m = 10, f0v = 0, f1m = 10, f1v = 0;
    let f2m = 10, f2v = 0, f3m = 10, f3v = 0;

    while (i < len) {
      const b = buf[i++];

      if (b === 10) break; // LF: line complete
      if (b === 32 || b === 13) continue; // spaces (and stray CRs) vanish

      if (b >= 128) {
        // A UTF-8 byte: continuation bytes belong to the current
        // character; a lead byte starts a non-ASCII character, which is
        // never a leading ASCII letter and never matches the pattern.
        // The answer is settled the moment a lead byte appears (the
        // pattern is broken and c0/c1 can no longer change), so skip
        // straight to the next line feed.
        if ((b & 0xc0) !== 0x80) {
          if (n === 0) c0 = -2;
          else if (n === 1) c1 = -2;
          bad = true;
          n++;
          const j = buf.indexOf(10, i);
          i = j === -1 ? len : j + 1;
          break;
        }
        continue;
      }

      // The tables fold case ('{' is no letter and stays other) and
      // hand back the byte's decimal contribution in one lookup each.
      const m = MUL[b];
      const pos = n;
      n++;

      if (pos === 0) {
        if (m === 100) { c0 = UP[b]; f0m = 100; f0v = DV[b]; }
        else { c0 = -2; bad = true; }
      } else if (pos === 1) {
        if (m === 100) { c1 = UP[b]; f1m = 100; f1v = DV[b]; }
        else { c1 = -2; bad = true; }
      } else if (pos === 2) {
        if (m === 10) f2v = DV[b];
        else bad = true;
      } else if (pos === 3) {
        if (m === 10) f3v = DV[b];
        else bad = true;
      } else if (m !== 0) {
        rem = rem * m + DV[b];
        if (rem >= 1e13) rem %= 97;
      } else {
        bad = true;
      }

      // Once the answer is settled (a broken pattern or more than 34
      // characters) the rest of the line cannot change it. `bad` is
      // already set whenever c0/c1 turn -2, so no separate XX check
      // is needed here.
      if (bad || n > 34) {
        const j = buf.indexOf(10, i);
        i = j === -1 ? len : j + 1;
        break;
      }
    }

    let valid = false;
    if (!bad && n >= 15 && n <= 34) {
      let r = rem % 97;
      r = r * f0m + f0v;
      r = r * f1m + f1v;
      r = r * f2m + f2v;
      r = r * f3m + f3v;
      valid = r % 97 === 1;
    }

    if (c0 >= 65 && c1 >= 65) {
      out[o++] = c0;
      out[o++] = c1;
    } else {
      out[o++] = 88; // X
      out[o++] = 88;
    }
    out[o++] = 32; // space
    if (valid) {
      out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    } else {
      out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
    }
  }

  return out.subarray(0, o);
}

let names = [];
try {
  names = readdirSync(IN_DIR).filter((name) => name.endsWith('.in'));
} catch {
  names = [];
}

if (names.length === 0) {
  // No input directory (a local smoke run): answer standard input on
  // standard output. Graded runs always mount the input file, so this
  // branch never runs there.
  process.stdout.write(solve(readFileSync(0)));
} else {
  for (const name of names) {
    const answer = solve(readFileSync(IN_DIR + '/' + name));
    const outPath = OUT_DIR + '/' + name.slice(0, -3) + '.out';
    writeFileSync(outPath, answer);
    try { chmodSync(outPath, 0o644); } catch { /* already readable */ }
  }
}
