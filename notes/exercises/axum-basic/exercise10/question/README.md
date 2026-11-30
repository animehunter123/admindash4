# Exercise 10 — Routing: many pages, one server

**Track A · 10**

## Goal

One server, four pages — the same shape as admindash4's
`router()` in `backend/src/main.rs`.

## Your task

- Add handlers and routes for `/board`, `/widgets`, `/links`.
- Curl each path and check the right text comes back; curl `/nope` and check it 404s.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3002/board` → `Message Board`; `curl http://127.0.0.1:3002/nope` → 404.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
