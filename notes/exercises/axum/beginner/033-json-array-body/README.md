
# 033 — A List Walks In

## Concept

Json<Vec<T>> deserializes a JSON array body into a vector of structs in one extractor.

## Task

Build POST /api/total accepting a JSON array of {"item": "...", "price": 12} objects and returning Json of {"count": n, "total": sum}. Send it an empty array too — a total of zero is still a total, philosophically and numerically.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Line { item: String, price: u32 }
#[derive(serde::Serialize)]
struct Bill { count: usize, total: u32 }

async fn total(axum::Json(lines): axum::Json<Vec<Line>>) -> axum::Json<Bill> { todo!() }
```

## Hints

- The top-level JSON value is an array, so the Rust type is Vec<Line>, not a wrapper struct.
- iter().map(|l| l.price).sum() does the arithmetic in one breath.
- count is just lines.len() — no loop required.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


