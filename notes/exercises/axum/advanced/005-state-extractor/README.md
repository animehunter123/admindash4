
# Axum 005 - State Extractor & Shared State

> Track: Axum · Exercise 5 of 25 · Hints only - no solutions.

## Concept

State<T> injects app-wide data set with .with_state(...). Shared mutable state is usually Arc<Mutex<T>> or Arc<RwLock<T>> so all handlers share one store.

## Task

Create struct AppState { title: String } in an Arc, a handler returning the title via State<Arc<AppState>>, wire .with_state(...), and add a second handler using the same state.

## Starter snippet

```rust
use std::sync::Arc;
use axum::extract::State;
struct AppState { title: String }
// TODO
```

## Hints

- Handler State type must match with_state's type exactly.
- Clone the Arc into state once; handlers receive clones cheaply.

## Check yourself

Both handlers read the same shared title.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


