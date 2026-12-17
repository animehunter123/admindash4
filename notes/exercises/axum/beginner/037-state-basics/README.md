
# 037 — The Server Remembers One Thing

## Concept

Router::with_state attaches shared state; the State<T> extractor hands each handler a clone of it.

## Task

Give your server a motto: put a String like "We serve soup, not ads." into state with .with_state(...), and a GET /motto handler taking State<String> that returns it. The handler must not contain the motto text itself — it has to ask the state, like everyone else.

## Starter

```rust
use axum::extract::State;

async fn motto(State(text): State<String>) -> String { todo!() }

// TODO: Router::new().route("/motto", get(motto)).with_state(...)
```

## Hints

- The state type in State<T> must match the with_state value's type exactly.
- String state is cloned per request — cheap enough for a motto, a hint about bigger data later.
- Forgetting with_state is a compile error, not a runtime surprise. Enjoy that.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


