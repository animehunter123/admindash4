
# 016 — Born and Vanished

## Concept

201 Created signals a successful creation; 204 No Content signals success with deliberately no response body.

## Task

Simulate a dragon adoption agency without any storage: POST /dragons returns 201 with "dragon reserved (not really)", and a handler for DELETE /dragons returns 204 with no body. Curl both with -i and compare how the responses feel different despite both being successes.

## Starter

```rust
use axum::http::StatusCode;

async fn reserve() -> (StatusCode, &'static str) { todo!() }
async fn release() -> StatusCode { todo!() }
// TODO: register POST and DELETE on /dragons
```

## Hints

- DELETE can be registered with routing::delete on the same path as the POST route, in a separate .route call.
- A 204 must not carry a body; returning just the StatusCode enforces that for you.
- 201 pairs naturally with a short confirmation string in the body.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


