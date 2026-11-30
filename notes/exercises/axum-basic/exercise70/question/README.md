# Exercise 70 — Middleware: log every request

**Track A · 70**

## Goal

Middleware wraps a handler: it sees the request before the handler and the response after. Logging is the classic first middleware.

## Your task

- Add a `log` middleware with `axum::middleware::from_fn` that prints the method + path, then calls `next.run(req)`.
- Apply it with `.layer(...)` so every route is logged.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3021/` prints the greeting, and the server log shows `GET /`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
