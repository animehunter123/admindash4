# Exercise 113 — Mini dashboard 5: polling widgets (solution)

**Track A · 113**

## How it works

Polling per widget keeps the updates independent: a slow widget cannot block the clock, because each is its own request to its own route. The shell renders the boxes with their `hx-get`/`hx-trigger` attributes once; after that the server only ever returns values, never pages. This is the cheap version of live — good enough for a homelab dashboard, and the stepping stone to SSE in the real app.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
