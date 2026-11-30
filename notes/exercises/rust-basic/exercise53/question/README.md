# Exercise 53 — Strings: String vs &str

**Track A · 53**

## Goal

Owned strings grow; borrowed string slices do not. Know which one you hold.

## Your task

- Make `greeting` a `String`, append `" admindash4"` with `push_str`, and print it.
- Print the length in bytes and the first word as a `&str` slice.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `Hello admindash4` and a length of 16.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
