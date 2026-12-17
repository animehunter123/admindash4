
# 031 — The Skipped Guest

## Concept

#[sqlx(skip)] excludes a field from row mapping and fills it with Default::default().

## Task

Your Bookmark struct carries a click_count_cache field that the app computes later and the query should never touch. Mark it skipped, fetch bookmarks with query_as, and confirm the field arrives as its default while everything else maps normally.

## Starter

```rust
#[derive(sqlx::FromRow)]
struct Bookmark { id: i64, title: String /* TODO: cache field, skipped */ }
```

## Hints

- The skipped field's type must implement Default.
- Skipped is for fields the row genuinely does not provide — not for columns you dislike.
- If the SELECT returns a column with the same name anyway, it is simply ignored.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


