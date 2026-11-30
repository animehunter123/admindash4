# Exercise 23 — htmx: live search filter (solution)

**Track A · 23**

## How it works

`hx-trigger="keyup changed delay:200ms"` waits until the
user pauses typing for 200 ms before asking the server — without
the delay, every keystroke would be a request. The server filters
with the iterator pipeline from exercise 06 and returns a fragment.
`#[serde(default)]` makes a missing `q` an empty string instead of
a 400, so the first load (no query yet) still works. admindash4's
home search is different in one way: it searches a pre-fetched
index locally in `search.ts` for speed, and only re-fetches the
index after edits — the server-side filter here is the pattern
Manage search uses.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
