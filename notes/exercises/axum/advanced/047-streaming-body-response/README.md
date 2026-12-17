
# 047 — The Never-Ending Reply

## Concept

Body::from_stream turns a Stream of byte chunks into a response body sent incrementally.

## Task

Build GET /countdown that streams the numbers 5 down to 1 as separate text chunks with a tiny delay between them, using a futures stream and Body::from_stream.

## Starter

```rust
use axum::body::Body;
async fn countdown() -> Body {
    // TODO: stream of Ok::<_, Infallible>(format!(...)) chunks
    todo!()
}
```

## Hints

- futures::stream::iter plus async delays, or tokio_stream, both work.
- Each chunk item must be a Result<Bytes-or-string, Error>.
- In tests, collect the body and assert the full text arrives in order.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


