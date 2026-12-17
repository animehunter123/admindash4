
# 077 — One Route, Two Costumes

## Concept

A handler can inspect the Accept header and choose between a Json and an Html representation of the same data.

## Task

Build GET /api-or-page/profile holding one hard-coded profile (name, title). If the request's Accept header contains "application/json", return Json; otherwise return an Html profile page. Test both personalities with curl -H and a browser — same data, the client picks the outfit.

## Starter

```rust
async fn profile(headers: axum::http::HeaderMap) -> impl axum::response::IntoResponse {
    // TODO: read accept, branch, unify with into_response()
    todo!()
}
```

## Hints

- headers.get("accept") then to_str and contains("application/json") is the whole negotiation engine.
- The two branches return different types; call .into_response() on each to unify.
- Browsers send a long Accept list that does not start with application/json — contains() is the right test, not equality.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


