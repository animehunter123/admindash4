# Exercise 19 — Maud loops and conditionals (solution)

**Track A · 19**

## How it works

`@for item in &items { ... }` repeats markup per item;
`@if condition { ... }` includes markup conditionally. Attributes
take Rust values in parentheses: `href=(app.route)`. The `&apps`
borrows the Vec so the loop can still use it afterwards (for
`apps.len()`). This is the rendering core of admindash4: nav items,
board posts, tree nodes and widget cards are all Vecs rendered by
`@for` loops with `@if` guards for visibility and roles.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
