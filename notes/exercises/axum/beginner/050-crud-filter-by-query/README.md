
# 050 — Only the Unfinished

## Concept

Query parameters can filter a list response: the handler reads all items, then selects a subset before serializing.

## Task

Extend GET /todos with an optional Query parameter done: Option<bool>. No parameter returns everything; ?done=true returns only finished todos; ?done=false returns only open ones. The filter runs in the handler over a snapshot of the store — the store itself is never modified by a GET.

## Starter

```rust
#[derive(serde::Deserialize)]
struct TodoFilter { done: Option<bool> }

async fn list(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Query(f): axum::extract::Query<TodoFilter>,
) -> axum::Json<Vec<Todo>> { todo!() }
```

## Hints

- Clone the items under a read lock, then filter the clone at leisure.
- filter(|t| f.done.is_none() || f.done == Some(t.done)) expresses all three cases in one predicate.
- GET handlers that mutate state are a code smell — this one must not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


