# Exercise 85 — Timeouts: don't wait forever

**Track A · 85**

## Goal

A handler that never returns holds a connection forever. A timeout layer caps it: slow requests fail fast instead of piling up.

## Your task

- Add `tower_http::timeout::TimeoutLayer` (2 seconds) to the router.
- Add `/slow` that sleeps 5 seconds and `/fast` that answers at once.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3036/fast` answers at once; `/slow` fails after ~2s instead of 5.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
