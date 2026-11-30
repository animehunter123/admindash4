# Exercise 56 — Lifetimes: returning the longest string (solution)

**Track A · 56**

## How it works

A reference is only valid while its owner lives. `longest` returns one of its inputs, so the return must live at least as long as the shorter-lived input — the annotation `'a` on both parameters and the return says exactly that: all three share one lifetime. String literals are `&'static str`, so they live forever and satisfy any lifetime. Most lifetimes are inferred; you write them only when a function takes two borrows and returns one.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
