# Exercise 76 — Query II: pagination

**Track A · 76**

## Goal

Long lists are served a page at a time. `page` and `per_page` are query parameters with defaults — the same shape admindash4 uses for search.

## Your task

- Serve 25 numbered items at GET `/items?page=2&per_page=10`.
- Default to page 1, 10 per page; clamp `per_page` to 1..=50.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3027/items?page=2&per_page=5'` returns items 6–10.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
