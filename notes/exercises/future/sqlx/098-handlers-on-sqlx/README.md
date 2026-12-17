
# 098 — Handlers Meet the Pool

## Concept

Axum handlers using State<PgPool> (or the Store trait) replace file reads with queries, keeping response shapes identical.

## Task

Port the search handler: instead of scanning parsed JSON, run a SQL query matching title/url/tags with LIKE or your backend's full-text option, returning the same JSON response shape as before. Diff the responses of old and new handlers on five sample queries.

## Starter

```rust
async fn search(State(pool): State<sqlx::PgPool>, Query(q): Query<SearchParams>) -> Json<serde_json::Value> {
    // TODO: SQL-backed search, same response shape
    todo!()
}
```

## Hints

- Bind the pattern as a parameter with % wildcards built in Rust — never format user text into SQL.
- Tags need a JOIN or EXISTS subquery; title-only matches are the easy half.
- Keep the response struct identical so the front end cannot tell the backend moved.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


