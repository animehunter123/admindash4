# Exercise 100 — htmx infinite scroll (solution)

**Track A · 100**

## How it works

`hx-trigger="revealed"` fires when the element enters the viewport — scrolling to the bottom of the list triggers the next fetch. `hx-swap="outerHTML"` replaces the sentinel itself with the new items plus a fresh sentinel for the following page, so the chain continues. When the server stops emitting a sentinel, the list simply ends. The server only ever serves one page; the browser assembles the whole list.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
