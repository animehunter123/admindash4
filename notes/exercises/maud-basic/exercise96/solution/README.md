# Exercise 96 — Maud + JSON: the same note, two shapes (solution)

**Track A · 96**

## How it works

Deriving both `Serialize` and `Deserialize` on one struct makes it the single source of truth: the JSON route returns `Json(note)` and the HTML route passes the same fields into `html!`. Adding a field means changing one struct, and both shapes gain it together. This is the server-side half of exercise 84's content negotiation — two routes instead of one branch, same guarantee.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
