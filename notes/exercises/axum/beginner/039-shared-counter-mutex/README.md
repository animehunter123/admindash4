
# 039 — The Click Counter

## Concept

Arc<Mutex<T>> in state lets many handlers mutate one shared value safely across concurrent requests.

## Task

Build a visitor counter: state holds Arc<Mutex<u64>> starting at 0, POST /visit increments it and returns the new count, GET /count returns the current count without changing it. Curl the POST five times and confirm GET agrees — the server finally remembers you, five times over.

## Starter

```rust
use std::sync::{Arc, Mutex};
use axum::extract::State;

type Counter = Arc<Mutex<u64>>;

async fn visit(State(c): State<Counter>) -> String { todo!() }
```

## Hints

- Lock with c.lock().unwrap(), mutate through the guard, and let the guard drop at scope end.
- Keep the lock short: increment, format, release.
- Arc<Mutex<T>> is Clone + Send + Sync, which is exactly what Axum demands of state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


