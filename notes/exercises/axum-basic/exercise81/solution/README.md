# Exercise 81 — Error pages: a friendly 404 (solution)

**Track A · 81**

## How it works

`.fallback(handler)` runs when no route matches — it receives the request URI, so it can name the missing path. A handler returning `(StatusCode, Html<String>)` sets both the status and the content type in one value. The fallback is also where a real app would log the miss: a burst of 404s for the same path usually means a broken link somewhere.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
