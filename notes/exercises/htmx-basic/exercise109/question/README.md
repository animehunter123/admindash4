# Exercise 109 — htmx pagination: prev / next

**Track A · 109**

## Goal

Pagination is a fragment with a memory: the current page travels in the query string, and prev/next just ask for page ± 1.

## Your task

- GET `/page?n=2` returns 5 items plus Prev/Next buttons (`hx-get` to `/page?n=1` / `n=3`, `hx-target="#page"`).
- No Prev on page 1, no Next on the last page.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3060/page?n=2'` shows items 6–10 with both buttons; `n=1` has no Prev.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
