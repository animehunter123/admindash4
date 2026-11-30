# Exercise 08 — Mini project: a word counter CLI

**Track A · 08**

## Goal

Put exercises 02–07 together: args, file I/O, `Result`,
iterators — a real little tool.

## Your task

- Read the file path from `args[1]` (print usage if missing).
- Read the file, count words and lines, print both. Try it on your own `Cargo.toml`.

## Run it

```bash
cargo run -- Cargo.toml
```

## Check you got it right

`cargo run -- Cargo.toml` prints the word and line counts for the file; with no argument it prints usage.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
