
# 047 — The Satisfying Delete

## Concept

DELETE removes an item from state and typically answers 204 No Content, or 404 when there was nothing to remove.

## Task

Add DELETE /todos/{index} that removes that item from the shared Vec, answering 204 on success and 404 when the index is invalid. After deleting, GET /todos must show the remaining items closing ranks — indices shift, and your comment should acknowledge that this is why real apps prefer stable ids.

## Starter

```rust
async fn remove(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Path(i): axum::extract::Path<usize>,
) -> axum::http::StatusCode { todo!() }
type Todos = std::sync::Arc<std::sync::RwLock<Vec<String>>>;
```

## Hints

- Vec::remove panics on a bad index — bounds-check first and return the 404 yourself.
- routing::delete registers the handler; curl needs -X DELETE.
- Returning just a StatusCode covers both outcomes with one type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


