
# 045 — Pick One From the Pile

## Concept

Fetching one item by index or id means returning Option-driven responses: the item, or a 404 when it is not there.

## Task

Extend the to-do list: GET /todos/{index} with a usize path parameter returns the item at that position as Json, or a 404 with the text "no such todo" when the index is out of range. The handler's return type must express both outcomes — a plain Json cannot say 404.

## Starter

```rust
async fn get_one(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Path(i): axum::extract::Path<usize>,
) -> impl axum::response::IntoResponse { todo!() }
type Todos = std::sync::Arc<std::sync::RwLock<Vec<String>>>;
```

## Hints

- Vec::get(index) returns Option — your two outcomes are already modeled.
- Match on the Option and return (StatusCode, ...) tuples of different shapes via into_response(), or use Result<Json<_>, (StatusCode, String)>.
- Cloning the found String out of the lock keeps lifetimes painless.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


