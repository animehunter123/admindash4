# Exercise 105 — htmx edit-in-place: click a row to edit it (solution)

**Track A · 105**

## How it works

The row is a `<div hx-get="/edit/0" hx-trigger="click">` — clicking swaps the row itself (`outerHTML`) for the edit form. The form posts back to the same id and the server returns the fresh row, which swaps in the same way. The state lives on the server the whole time; the browser only ever holds the current fragment. Cancel is just another `hx-get` of the row route.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
