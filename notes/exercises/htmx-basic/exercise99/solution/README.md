# Exercise 99 — htmx polling: a live clock (solution)

**Track A · 99**

## How it works

`hx-trigger="every 2s"` turns the element into a timer: htmx issues the `hx-get` every two seconds and swaps the answer into the element itself (the default target is the element carrying the attributes). The server stays dumb — it just answers the time — and the browser does the repeating. Polling is the simplest live update; SSE (exercise 113's dashboard) is the efficient one.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
