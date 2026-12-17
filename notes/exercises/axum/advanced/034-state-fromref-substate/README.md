
# 034 — Borrowing a Slice of State

## Concept

FromRef lets a handler extract a sub-state (one field) from the app's larger state struct automatically.

## Task

Define AppState { db: Db, title: String } with Db cloneable, derive or implement FromRef<AppState> for Db, and write a handler that takes State<Db> while another takes State<AppState>.

## Starter

```rust
#[derive(Clone)]
struct AppState { db: Db, title: String }
// TODO: impl FromRef<AppState> for Db (or derive it)
async fn handler(State(db): State<Db>) { todo!() }
```

## Hints

- axum::extract::FromRef is the trait; there is a derive macro behind the macros feature.
- The sub-state must be Clone because extraction clones it out.
- The router is still built once with the full AppState.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


