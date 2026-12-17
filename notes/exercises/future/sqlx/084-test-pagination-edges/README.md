
# 084 — Pagination Edge Patrol

## Concept

LIMIT/OFFSET repository functions need tests at the boundaries: empty page, partial page, page past the end.

## Task

Write list_bookmarks(page, per_page) with LIMIT/OFFSET, then patrol the edges in tests: 7 bookmarks, per_page 3 — page 1 has 3, page 3 has 1, page 4 has 0 and does not error. Assert counts, not vibes.

## Starter

```rust
async fn list(pool: &sqlx::PgPool, page: i64, per: i64) -> sqlx::Result<Vec<Bookmark>> {
    // TODO: ORDER BY id LIMIT ? OFFSET ?
    todo!()
}
```

## Hints

- Without ORDER BY, 'page 2' is a random sample wearing a trench coat.
- OFFSET math: page is 1-based in the API, 0-based in the arithmetic — the off-by-one lives exactly there.
- Bind LIMIT and OFFSET as parameters; both databases accept placeholders there.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


