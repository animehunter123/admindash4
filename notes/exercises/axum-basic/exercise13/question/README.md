# Exercise 13 — Shared state: a counter

**Track A · 13**

## Goal

Handlers are stateless — so where does the count live?
In shared state, handed to every handler by the router.

## Your task

- Keep a counter in `Arc<Mutex<u64>>` shared state; `GET /` adds 1 and returns `visits: N`.
- Curl it three times and check the number grows 1, 2, 3.

## Run it

```bash
cargo run
```

## Check you got it right

Three curls to `http://127.0.0.1:3005/` print `visits: 1`, `visits: 2`, `visits: 3`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
