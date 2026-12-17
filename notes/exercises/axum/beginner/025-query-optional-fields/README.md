
# 025 — Maybe a Page Number

## Concept

Option<T> fields in a Query struct make parameters optional; absent ones arrive as None instead of rejecting the request.

## Task

Build GET /list with optional page: Option<u32> and optional filter: Option<String>. Return a sentence reporting what was actually provided, e.g. "page 2, no filter". All four combinations of present/absent must work — no 400s allowed in this café.

## Starter

```rust
#[derive(serde::Deserialize)]
struct ListParams { page: Option<u32>, filter: Option<String> }

async fn list(axum::extract::Query(p): axum::extract::Query<ListParams>) -> String { todo!() }
```

## Hints

- unwrap_or and match on Option turn absence into friendly defaults or wording.
- A present-but-unparseable page (?page=abc) still rejects — optional is not the same as anything-goes.
- Test all four combinations with curl before calling it done.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


