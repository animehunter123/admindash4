
# 043 — No, You May Not Upload the Internet

## Concept

DefaultBodyLimit and the Bytes extractor bound request body size; oversized bodies are rejected before allocation runs away.

## Task

Create POST /echo-len accepting Bytes and returning its length, cap that one route at 16 bytes with DefaultBodyLimit, and test an 8-byte body (200) against a 64-byte body (413).

## Starter

```rust
use axum::extract::DefaultBodyLimit;
// TODO: route(...).layer(DefaultBodyLimit::max(16))
async fn echo_len(body: Bytes) -> String { todo!() }
```

## Hints

- DefaultBodyLimit is applied as a layer on a single route or router.
- Bytes implements FromRequest and consumes the body, so it goes last.
- 413 Payload Too Large is the status to assert in the big-body test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


