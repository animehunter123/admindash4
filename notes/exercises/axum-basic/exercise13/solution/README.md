# Exercise 13 — Shared state: a counter (solution)

**Track A · 13**

## How it works

`Arc<Mutex<T>>` is the standard answer to 'shared mutable
state across async handlers': `Arc` lets many owners share
one value, `Mutex` lets only one of them touch it at a time
(`.lock()` blocks until it is free). `.with_state(...)`
attaches the value to the router; `State<T>` in a handler
pulls it back out. admindash4's real `AppState` is the same
idea at full size: the store, config and broadcast hub,
shared by every handler. (Its write path uses a dedicated
`write_lock` mutex so two writes can never interleave.)

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
