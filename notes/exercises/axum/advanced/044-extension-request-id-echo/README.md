
# 044 — Passing Notes via Extensions

## Concept

Request extensions carry per-request data inserted by middleware; handlers read them with the Extension<T> extractor.

## Task

Skip the middleware for now: write a handler taking Extension<RequestId> (a String newtype) plus a tiny from_fn middleware that inserts a fixed id, and have the handler echo it in a response header.

## Starter

```rust
#[derive(Clone)]
struct RequestId(String);
async fn handler(Extension(id): Extension<RequestId>) -> impl IntoResponse { todo!() }
```

## Hints

- Middleware inserts with request.extensions_mut().insert(...).
- A missing extension is a 500 rejection — your middleware guarantees presence.
- Extension values must be Clone + Send + Sync, hence the newtype wrapper.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


