
# Axum 001 - Your First Router & GET Route

> Track: Axum · Exercise 1 of 25 · Hints only - no solutions.

## Concept

Axum routes map (method, path) to async handler functions. Router::new().route("/", get(handler)) plus axum::serve runs it. Handlers can return anything implementing IntoResponse, including plain &str.

## Task

Build a router with GET / returning "admindash" and GET /health returning "ok". Serve it on 127.0.0.1:3000 (scratch project) or write it complete and check with cargo check.

## Starter snippet

```rust
// Cargo: axum = "0.8", tokio full
use axum::{routing::get, Router};
async fn home() -> &'static str { "admindash" }
// TODO: health + main + serve
```

## Hints

- tokio::main + TcpListener::bind + axum::serve are the three boilerplate steps.
- A handler is just an async fn - no trait to implement.

## Check yourself

Both routes return their text when curled (or cargo check passes with correct wiring).

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


