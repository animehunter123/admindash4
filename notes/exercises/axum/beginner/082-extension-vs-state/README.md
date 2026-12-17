
# 082 — The Other Pocket

## Concept

Extension layers attach per-request values that handlers extract with Extension<T>; unlike State it is added by middleware/layer rather than with_state.

## Task

Attach a String slogan to every request using an Extension layer, and have GET /slogan read it with the Extension extractor and return it. Then write a comment comparing Extension and State: who sets each, and when you'd reach for the layer-based one (hint: values computed per-app by libraries or middleware).

## Starter

```rust
use axum::{Extension, Router, routing::get};

async fn slogan(Extension(s): Extension<String>) -> String { todo!() }
// TODO: Router...layer(Extension("...".to_string()))
```

## Hints

- A missing Extension panics/rejects at request time, unlike with_state which the compiler checks — feel the trade-off.
- Extension values must be Clone + Send + Sync, same family of rules as State.
- State is usually preferred for app data; Extension shines for cross-cutting add-ons.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


