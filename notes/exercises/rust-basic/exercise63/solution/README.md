# Exercise 63 — Pattern matching, deep (solution)

**Track A · 63**

## How it works

A match arm can carry a guard — `n if n >= 90` — an extra condition checked after the pattern matches. Arms are tried top to bottom, so order matters: the broad catch-all `_` must come last. `if let Some(x) = value` is a one-arm match for the case you care about, ignoring the rest. `while let` repeats that while the pattern keeps matching — the classic way to drain an `Option` or a stack.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
