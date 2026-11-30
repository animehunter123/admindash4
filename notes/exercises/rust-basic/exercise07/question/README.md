# Exercise 07 — Modules and tests

**Track A · 07**

## Goal

Split code into modules and prove it works with `cargo test` —
the habit that keeps a growing project safe.

## Your task

- Move `double` into `mod math` and call it as `math::double(21)`.
- Add a test module asserting `double(21) == 42`.

## Run it

```bash
cargo test
```

## Check you got it right

`cargo test` passes 1 test (`double(21) == 42`).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
