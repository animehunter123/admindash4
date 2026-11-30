# Exercise 63 — Pattern matching, deep

**Track A · 63**

## Goal

`match` is exhaustive — the compiler checks you handled every case. Guards and `if let` handle the cases you only sometimes care about.

## Your task

- Match a `u32` score with guards: 90+ is A, 70+ is B, anything else is C.
- Use `if let Some(x)` to print a value only when an `Option` is `Some`.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `grade: A` and `got: 42`, and nothing for the `None` case.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
