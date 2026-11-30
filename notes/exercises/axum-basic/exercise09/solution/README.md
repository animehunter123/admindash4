# Exercise 09 — Your first Axum server (solution)

**Track A · 09**

## How it works

`#[tokio::main]` boots the async runtime. `Router::new()`
builds a routing table; `.route("/", get(hello))` says GET /
runs `hello`. A handler returns anything that implements
`IntoResponse` — `&'static str` is the simplest: it becomes a
200 response with a text body. `axum::serve` binds the listener
and serves forever. admindash4's `backend/src/main.rs` is this
same shape, with ~100 routes instead of one.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
