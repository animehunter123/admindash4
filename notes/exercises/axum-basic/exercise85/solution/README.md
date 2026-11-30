# Exercise 85 — Timeouts: don't wait forever (solution)

**Track A · 85**

## How it works

`TimeoutLayer::new(Duration::from_secs(2))` wraps the service: if the inner handler has not responded in time, the layer drops the future and answers with an error instead. The slow handler is still cancelled — its `sleep` is dropped, not left running. Timeouts are a layer like any other, applied with `.layer(...)` on the router; put it outside the routes it should guard. admindash4's remote-shell calls need exactly this, so a dead Windows box cannot hang the dashboard.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
