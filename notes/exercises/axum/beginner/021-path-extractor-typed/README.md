
# 021 — Numbers or Bust

## Concept

Path<u64> asks Axum to parse the segment as a number; a non-numeric segment is rejected with a 400 before your handler runs.

## Task

Build GET /square/{n} where n is a u64, returning the square as text. Then deliberately visit /square/banana and capture the rejection response in a comment: note the status code and who wrote that error (not you).

## Starter

```rust
use axum::extract::Path;

async fn square(Path(n): Path<u64>) -> String {
    // TODO: n * n, formatted
    todo!()
}
```

## Hints

- The parse happens in the extractor, before your code — your handler can trust n completely.
- Try a negative number too and see which rejection you get.
- u64 multiplication overflows in debug for huge inputs; keep test values friendly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


