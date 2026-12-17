
# 014 — Headers Are Just Post-it Notes

## Concept

A handler can return (HeaderMap, body) or use AppendHeaders to attach custom response headers.

## Task

Make GET /secret-snack return the text "the biscuits are in the piano" plus a custom header X-Snack-Location: piano. Verify with curl -i that your header actually rides along — a header nobody can see is just a diary entry.

## Starter

```rust
use axum::http::{HeaderMap, HeaderValue};

async fn snack() -> (HeaderMap, &'static str) {
    // TODO: insert X-Snack-Location, return headers + body
}
```

## Hints

- HeaderMap::insert takes a header name and a HeaderValue::from_static for literals.
- Header names are case-insensitive on the wire; curl will show them lowercased.
- The tuple order is (headers, body) — headers first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


