# Exercise 74 — Shared state II: a todo list (solution)

**Track A · 74**

## How it works

`Arc` shares ownership across handlers (each request gets a clone of the pointer, not of the data). `RwLock` guards the data: `.read()` takes a shared lock, `.write()` an exclusive one, and both block until the lock is free. `.await` on the lock is the tokio version — it yields instead of blocking the thread. `.with_state(...)` attaches the state to the router, and `State(...)` extracts it in a handler.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
