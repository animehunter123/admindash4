
# 056 — Errors Deserve JSON Too

## Concept

API errors are often JSON bodies like {"error": "..."} paired with a status, produced by returning (StatusCode, Json<...>).

## Task

Build GET /api/treasure/{code} where only code 42 opens the vault: success returns Json {"gold": 1000}; any other code returns 403 with Json {"error": "wrong code"}. Both paths speak JSON — an API that replies to errors in plain text is muttering to itself.

## Starter

```rust
#[derive(serde::Serialize)]
struct Gold { gold: u32 }
#[derive(serde::Serialize)]
struct ApiError { error: String }
// TODO: one handler, two JSON shapes, honest status codes
```

## Hints

- The two return shapes differ, so unify them with into_response() or an enum-free Result<Json<Gold>, (StatusCode, Json<ApiError>)>.
- 403 Forbidden fits 'I understand you, and no.'
- Keep the error field name boring and stable: clients will parse it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


