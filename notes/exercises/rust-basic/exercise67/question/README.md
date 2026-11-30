# Exercise 67 — CLI arguments: parse or explain

**Track A · 67**

## Goal

A CLI's interface is its arguments. Parse them, validate them, and print usage instead of crashing when they are wrong.

## Your task

- Read the arguments with `env::args()`. The program takes one number.
- Print its double; with no argument (or a non-number), print usage and exit with code 2.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run -- 21` prints `42`; `cargo run` prints usage and exits 2.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
