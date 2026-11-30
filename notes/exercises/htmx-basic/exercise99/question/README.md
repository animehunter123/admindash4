# Exercise 99 — htmx polling: a live clock

**Track A · 99**

## Goal

Polling is htmx on a timer: `hx-trigger="every 2s"` re-fetches a fragment forever. No JavaScript, no WebSocket.

## Your task

- Add a `<div id="clock" hx-get="/time" hx-trigger="every 2s">` to the page.
- GET `/time` returns the current seconds since the epoch.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3050/time` twice, a second apart, prints two different numbers.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
