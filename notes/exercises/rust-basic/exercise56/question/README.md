# Exercise 56 — Lifetimes: returning the longest string

**Track A · 56**

## Goal

When a function returns a borrow, the compiler must know whose data it borrows. That is what a lifetime annotation says.

## Your task

- Write `fn longest<'a>(a: &'a str, b: &'a str) -> &'a str` returning the longer input.
- Call it with two string literals and print the result.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `longest: admindash4`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
