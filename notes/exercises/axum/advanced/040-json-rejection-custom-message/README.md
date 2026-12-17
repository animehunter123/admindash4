
# 040 — Sorry, That JSON Was Gibberish

## Concept

JsonRejection classifies why a Json body failed (missing content type, syntax error, wrong shape) and can be matched to craft friendlier errors.

## Task

Write a handler taking Result<Json<Payload>, JsonRejection> that returns 201 on success and, on failure, a JSON error naming the rejection kind with the right status from the rejection itself.

## Starter

```rust
use axum::extract::rejection::JsonRejection;
async fn create(payload: Result<Json<Payload>, JsonRejection>) -> impl IntoResponse { todo!() }
```

## Hints

- Extractors that can fail may be taken as Result<_, Rejection> so the handler decides.
- JsonRejection has status() and body_text() helpers worth reading in the docs.
- Match on the variant if you want a custom message per failure kind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


