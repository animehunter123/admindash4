# Exercise 91 — Maud tables: rows and a total (solution)

**Track A · 91**

## How it works

`@for (name, price) in &items` inside `html!` repeats the row markup once per item — the loop variable is in scope for the whole row. The total is computed before the template runs, in plain Rust, and inserted as a value: templates display, they do not calculate. Keeping the maths out of the markup is what keeps a template readable when the table grows a sort order or a filter.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
