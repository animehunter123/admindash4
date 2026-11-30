# Exercise 100 — htmx infinite scroll

**Track A · 100**

## Goal

Infinite scroll is a sentinel: an element at the bottom of the list that fetches the next page the moment it scrolls into view.

## Your task

- Serve `/items?page=N` returning 5 items plus a sentinel `<div hx-get="/items?page=N+1" hx-trigger="revealed" hx-swap="outerHTML">`.
- The last page returns no sentinel.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3051/items?page=1'` returns items 1–5 and a sentinel for page 2; page 3 has no sentinel.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
