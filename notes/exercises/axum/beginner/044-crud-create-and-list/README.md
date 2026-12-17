
# 044 — A To-Do List Is Born

## Concept

In-memory CRUD starts with two operations: POST to push a new item into shared Vec state, GET to list what is there.

## Task

Start a real little app — a to-do list in memory. State: Arc<RwLock<Vec<String>>>. POST /todos with Json {"text": "..."} adds an item and returns 201; GET /todos returns all items as a Json array of strings. Restarting the server wipes the list, and that is fine — goldfish memory, honest scope.

## Starter

```rust
type Todos = std::sync::Arc<std::sync::RwLock<Vec<String>>>;
#[derive(serde::Deserialize)]
struct NewTodo { text: String }

async fn add(axum::extract::State(t): axum::extract::State<Todos>, axum::Json(n): axum::Json<NewTodo>) -> axum::http::StatusCode { todo!() }
```

## Hints

- POST returns StatusCode::CREATED once the push succeeds.
- The list handler returns Json of a cloned Vec<String> — clone under the read lock, respond after.
- This state shape returns in the next several exercises; set it up cleanly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


