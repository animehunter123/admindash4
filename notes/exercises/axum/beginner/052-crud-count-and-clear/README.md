
# 052 — How Many, and Begone

## Concept

Aggregate endpoints read derived facts from state (like a count), and bulk-delete endpoints clear a collection in one mutation.

## Task

Finish the to-do API with two endpoints: GET /todos/count returning Json {"total": n, "done": d, "open": o} computed from the store, and DELETE /todos clearing every item and returning how many were removed as text. Counting is a read; clearing is a write — use the right lock for each.

## Starter

```rust
#[derive(serde::Serialize)]
struct Counts { total: usize, done: usize, open: usize }

async fn counts(axum::extract::State(t): axum::extract::State<Todos>) -> axum::Json<Counts> { todo!() }
```

## Hints

- done is a filtered count; open is total minus done — compute, don't store.
- Vec::clear returns nothing, so capture len() before clearing to report removals.
- Resetting next_id on clear is a design choice; pick one and note why in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


