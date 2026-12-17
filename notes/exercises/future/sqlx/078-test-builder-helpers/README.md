
# 078 — Bookmark Factories

## Concept

Test data builders (functions with sensible defaults and override knobs) keep tests focused on the one field they care about.

## Task

Write a make_bookmark(pool, overrides...) helper — or a tiny builder struct — that inserts a bookmark with a random unique title and URL by default, letting a test override just the tree or tags. Rewrite an older verbose test to use it and count the lines you saved.

## Starter

```rust
struct BookmarkSpec { title: Option<String>, tree: Option<String> } // TODO: builder + insert fn
// usage: insert_bookmark(&pool, BookmarkSpec::default()).await
```

## Hints

- Uniqueness by default (a counter or random suffix) prevents tests colliding on unique constraints.
- Default everything, override one thing: that ratio is what makes the helper worth having.
- The helper returns the new id so tests can fetch exactly what they made.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


