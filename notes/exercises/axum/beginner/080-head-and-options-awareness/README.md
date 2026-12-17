
# 080 — The Quiet Methods

## Concept

Routes registered with get() automatically answer HEAD requests with the GET headers and no body.

## Task

Take any GET route and probe it with curl -I (HEAD). Record in a comment: the status, the content-length compared to the GET response, and the body size (zero). Then write one sentence on why a client might want headers without a body — bandwidth is the obvious suspect.

## Starter

```rust
// No code changes needed. Record findings:
// GET content-length: ???
// HEAD content-length: ???  body bytes: ???
// Why HEAD exists:
```

## Hints

- curl -I sends HEAD; curl -i -X HEAD can confuse — use -I.
- Axum/tower strip the body for HEAD automatically; the handler still runs.
- Matching content-length with an empty body is correct behavior, not a bug.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


