# Exercise 24 — htmx: delete with a confirm (solution)

**Track A · 24**

## How it works

`hx-confirm` shows the browser's confirm dialog and only
sends the request when the user accepts — the cheapest 'are you
sure?' there is. `hx-post=(format!(...))` builds the URL per row
inside Maud. The handler removes the index (guarding `id <
len()` so a stale button cannot panic) and returns the same
`list_fragment` as the add flow — one renderer, every mutation.
admindash4's deletes add one more layer: the server snapshots
the data file before a destructive write, so a delete can be
undone from History.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
