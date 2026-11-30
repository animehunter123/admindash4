# Exercise 104 — htmx swaps: replace, append, prepend (solution)

**Track A · 104**

## How it works

`innerHTML` (the default) replaces the target's children and keeps the target — safe for a list you refill. `outerHTML` replaces the target element itself, so the target is gone afterwards (useful for edit-in-place, exercise 105). `beforeend` appends inside the target, keeping what was there — the add-a-post swap. The swap happens after the response arrives; `hx-swap` only names the strategy, never the data.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
