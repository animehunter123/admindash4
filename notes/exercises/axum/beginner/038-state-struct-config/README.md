
# 038 — A Config in a Coat Pocket

## Concept

State is usually a struct bundling several config values, shared by all handlers instead of global constants.

## Task

Define an AppConfig struct { bakery_name: String, max_orders: u32, open: bool } as state. GET / returns "Welcome to <bakery_name>", and GET /status returns whether it is open and how many orders it can take. Change the values in one place (main) and watch both handlers agree.

## Starter

```rust
#[derive(Clone)]
struct AppConfig { bakery_name: String, max_orders: u32, open: bool }

async fn home(axum::extract::State(cfg): axum::extract::State<AppConfig>) -> String { todo!() }
```

## Hints

- State types must be Clone — derive it on your struct.
- Destructure fields out of cfg or access cfg.field directly.
- Handlers receive the state by value (a clone), so no lifetimes to fight.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


