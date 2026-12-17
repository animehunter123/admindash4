
# 094 — The store.rs Seam, Revisited

## Concept

Defining a Store trait with JSON-file and sqlx implementations lets handlers stay unchanged while the backend swaps.

## Task

Mirror admindash's existing store seam: define a small trait (list_bookmarks, add_bookmark, search) with two implementations — one over the parsed JSON data, one over sqlx — and a test that runs the SAME assertions against both.

## Starter

```rust
trait Store {
    async fn list_bookmarks(&self, tree: &str) -> anyhow::Result<Vec<Bookmark>>;
    // TODO: add_bookmark, search
}
// TODO: JsonStore, SqlxStore, one shared test body
```

## Hints

- async fn in traits is stable now, but returning impl Future is the explicit alternative — either is fine here.
- The shared test body taking &dyn Store (or a generic) is where behavioral drift gets caught.
- Keep the trait at handler-shaped operations, not raw SQL verbs, or the JSON side cannot keep up.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


