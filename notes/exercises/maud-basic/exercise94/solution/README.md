# Exercise 94 — Maud selects: a dropdown from a list (solution)

**Track A · 94**

## How it works

Maud's `@for` generates one `<option>` per value, and a boolean attribute like `selected` appears when its Rust expression is true: `option value=(t) selected[is_selected]`. The bracket form `attr[condition]` is Maud's conditional attribute — the attribute is emitted only when the condition holds. The current value arrives as a query parameter, so the server knows which option to mark before it renders anything.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
