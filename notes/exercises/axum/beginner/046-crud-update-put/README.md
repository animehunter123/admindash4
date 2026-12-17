
# 046 — Rewrite the List Item

## Concept

An update handler combines Path (which item), Json (new content) and mutable state, and must handle the missing-item case.

## Task

Add POST /todos/{index}/replace taking Json {"text": "..."} that overwrites the item at that index, returning the updated item as Json — or 404 if the index is out of range. Replacing a non-existent todo must not silently grow the list; Vec semantics are not CRUD semantics.

## Starter

```rust
async fn replace(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Path(i): axum::extract::Path<usize>,
    axum::Json(n): axum::Json<NewTodo>,
) -> impl axum::response::IntoResponse { todo!() }
type Todos = std::sync::Arc<std::sync::RwLock<Vec<String>>>;
#[derive(serde::Deserialize)] struct NewTodo { text: String }
```

## Hints

- Check i < len before indexing, or use get_mut and match on it.
- A write lock is required — you are mutating, not peeking.
- Return the new text so the client can confirm what landed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


