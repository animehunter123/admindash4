
# 041 — The Guest List

## Concept

Arc<RwLock<Vec<T>>> state supports many concurrent readers and occasional writers, a natural fit for in-memory collections.

## Task

Build a party guest list: state is Arc<RwLock<Vec<String>>> seeded with two names. GET /guests returns the names joined by commas; POST /guests/{name} adds a name and returns the new list size. Readers party together; writers wait their turn.

## Starter

```rust
use std::sync::{Arc, RwLock};
type Guests = Arc<RwLock<Vec<String>>>;

async fn list(axum::extract::State(g): axum::extract::State<Guests>) -> String { todo!() }
```

## Hints

- Read with .read().unwrap() for GET, .write().unwrap() for POST — the names are the API.
- Join with ", " via slice::join after cloning or while holding the read guard.
- Seeding happens where the state value is constructed in main, not in a handler.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


