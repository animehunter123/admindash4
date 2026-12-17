
# Axum 020 - Testing with oneshot: GET

> Track: Axum · Exercise 20 of 25 · Hints only - no solutions.

## Concept

Axum routers are testable without a server: router.oneshot(Request::builder()...) returns a response; read status and body with axum::body::to_bytes. admindash4's backend tests lean on this style.

## Task

Refactor a small router into fn app() -> Router, write a #[tokio::test] asserting GET / returns 200 and body contains 'admindash', and one asserting an unknown path is 404.

## Starter snippet

```rust
// Cargo dev: tower = { version = "0.5", features = ["util"] }
use axum::http::{Request, StatusCode};
use tower::ServiceExt;
// TODO: app() + two tests
```

## Hints

- oneshot consumes the router - build a fresh app() per test.
- to_bytes needs a size limit argument in current axum.

## Check yourself

cargo test passes both tests without binding a port.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


