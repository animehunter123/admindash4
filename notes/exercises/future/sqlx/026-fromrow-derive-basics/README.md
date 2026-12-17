
# 026 — FromRow, At Your Service

## Concept

#[derive(FromRow)] maps query columns onto struct fields by name for the runtime query_as function.

## Task

Fetch all bookmarks with the runtime sqlx::query_as into a Bookmark struct deriving FromRow, then print them as a numbered list like a very organized butler.

## Starter

```rust
#[derive(sqlx::FromRow)]
struct Bookmark { id: i64, title: String, url: String }
// TODO: query_as::<_, Bookmark>("SELECT ...") and fetch_all
```

## Hints

- query_as (no bang) is the runtime partner of FromRow; the macro version does not need the derive.
- Column names must match field names exactly, case included.
- Extra struct fields with no matching column are an error, not a default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


