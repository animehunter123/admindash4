
# Axum 003 - Path Extractor

> Track: Axum · Exercise 3 of 25 · Hints only - no solutions.

## Concept

Path<T> pulls dynamic segments from the URL - /nodes/{id} in axum 0.8 syntax - into a typed value. Failed parsing yields a rejection, not a panic.

## Task

Add GET /nodes/{id} with Path<u64> returning the id, and GET /trees/{tree}/nodes/{id} with Path<(String, u64)>. Return readable strings.

## Starter snippet

```rust
use axum::extract::Path;
async fn node(Path(id): Path<u64>) -> String { format!("node {id}") }
// TODO: two-segment handler + routes
```

## Hints

- Destructure in the argument: Path(id): Path<u64>.
- Tuple Path order matches segment order in the path.

## Check yourself

Both routes echo the right values; a non-numeric id is rejected, not panicked.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


