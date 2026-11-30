# Exercise 62 — Iterators II: chains that do the work

**Track A · 62**

## Goal

Iterators compose: a chain of small steps replaces a loop full of temporary variables.

## Your task

- From `vec![vec![1, 2], vec![3, 4]]`, flatten it and sum all numbers with `flat_map` + `sum`.
- Zip `names` with `scores`, enumerate the pairs, and print `1. Lock: 42` style lines.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `total: 10` and numbered `name: score` lines.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
