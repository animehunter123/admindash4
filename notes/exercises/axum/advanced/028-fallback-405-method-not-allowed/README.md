
# 028 — Wrong Verb, Right Answer

## Concept

MethodRouter::fallback runs when a path matches but the HTTP method does not, letting you customize the 405 response.

## Task

Create a path that only accepts GET, attach a method fallback that answers 405 with a JSON hint naming the allowed verb, and test it with a DELETE request.

## Starter

```rust
use axum::routing::get;
// TODO: get(show).fallback(method_fallback)
async fn method_fallback() -> impl IntoResponse { todo!() }
```

## Hints

- This fallback lives on the method router returned by get(), not on Router.
- StatusCode::METHOD_NOT_ALLOWED is the status you want.
- A handler returning Json still needs the explicit 405 status tuple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


