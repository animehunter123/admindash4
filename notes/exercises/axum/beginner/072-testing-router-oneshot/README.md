
# 072 — A Full Request, In a Test

## Concept

tower::ServiceExt::oneshot sends a hand-built Request through the whole Router in a test, exercising routing and extractors without a network.

## Task

Write a test that builds your router, fires a oneshot GET request at an existing route, and asserts the response status is 200 and the body text matches. Add a second test hitting an unknown path asserting 404. You will need tower with the util feature and http-body-util or axum's body reading helpers to turn the body into a string — discovering that incantation is part of the exercise.

## Starter

```rust
use tower::ServiceExt;
use axum::{body::Body, http::{Request, StatusCode}};

#[tokio::test]
async fn home_works() {
    let app = build_app();
    // TODO: oneshot a request, assert status + body
}
```

## Hints

- Request::builder().uri("/").body(Body::empty()) builds the test request.
- Reading the body: axum::body::to_bytes(response.into_body(), usize::MAX).await turns it into bytes you can String::from_utf8.
- The app must be a function returning the Router so tests and main share it — refactor main to call it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


