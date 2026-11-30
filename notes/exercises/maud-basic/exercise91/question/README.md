# Exercise 91 — Maud tables: rows and a total

**Track A · 91**

## Goal

A table is a loop over rows plus a total row computed in Rust. The template shows the data; the code does the maths.

## Your task

- Render a table of `(item, price)` pairs with `@for`, one row each.
- Add a final row with the total, computed with `.iter().map(...).sum()`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3042/` shows three rows and a total of 30.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
