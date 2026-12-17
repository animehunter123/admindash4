
# 078 — Page Two of the Saga

## Concept

Pagination is slicing a collection by offset and limit, both arriving as query parameters with sensible defaults.

## Task

Serve GET /books over a hard-coded Vec of 25 book titles (generate them in code as "Book 01".."Book 25") with page (default 1) and per_page (default 10) query parameters, returning Json of just that slice plus nothing else. Page 3 at default size must contain exactly 5 books; an out-of-range page returns an empty array, not an error.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Page { page: Option<usize>, per_page: Option<usize> }

async fn books(axum::extract::Query(p): axum::extract::Query<Page>) -> axum::Json<Vec<String>> { todo!() }
```

## Hints

- start = (page - 1) * per_page; then slice with skip(start).take(per_page) so out-of-range yields empty instead of panicking.
- Indexing a Vec with a range can panic; iterators skip/take cannot.
- Guard page 0: treat it as page 1 or clamp with .max(1) — pick one and comment it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


