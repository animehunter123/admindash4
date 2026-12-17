
# 029 — Where Am I, What Am I Doing

## Concept

The Uri and Method extractors hand a handler the full request URI and HTTP method without touching headers or body.

## Task

Build a route registered for both GET and POST at /mirror that returns "You sent a <METHOD> to <full uri>" using the Uri and Method extractors. One handler serving two methods, reporting both facts like a very literal parrot.

## Starter

```rust
use axum::http::{Method, Uri};

async fn mirror(method: Method, uri: Uri) -> String {
    todo!()
}
// TODO: register with get(mirror).post(mirror) or on(...)
```

## Hints

- Method implements Display, so format! can print it directly.
- Uri includes the query string if one was sent — try /mirror?x=1.
- These extractors never fail; they are infallible observers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


