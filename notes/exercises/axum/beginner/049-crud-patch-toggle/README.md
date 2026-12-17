
# 049 — Flip the Done Switch

## Concept

A PATCH-style endpoint modifies one field of an existing item, locating it by id and mutating through a write lock.

## Task

Add POST /todos/{id}/toggle that flips the done flag of the todo with that id and returns the updated todo as Json, or 404 if the id is unknown. Toggling twice must restore the original state — the universe's undo button.

## Starter

```rust
async fn toggle(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Path(id): axum::extract::Path<u64>,
) -> impl axum::response::IntoResponse { todo!() }
type Todos = std::sync::Arc<std::sync::RwLock<Store>>;
struct Store { items: Vec<Todo>, next_id: u64 }
```

## Hints

- iter_mut().find(...) gives you a &mut Todo to flip in place.
- Clone the updated todo before returning it as Json so the lock guard can drop.
- The 404 path and the success path have different body types — into_response() unifies them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


