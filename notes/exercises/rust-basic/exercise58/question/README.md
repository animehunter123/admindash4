# Exercise 58 — Generics: one function, many types

**Track A · 58**

## Goal

A generic function works for any type that satisfies its bounds — write it once, use it for numbers, strings, anything comparable.

## Your task

- Write `fn largest<T: PartialOrd>(a: T, b: T) -> T` returning the larger value.
- Call it with two numbers and two `&str`s and print both results.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `larger number: 42` and `larger word: widgets`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
