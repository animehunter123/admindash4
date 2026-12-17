
# 066 — Every Request Gets a Number

## Concept

Middleware can mutate the response after next.run, e.g. inserting an x-request-id header built from a shared atomic counter.

## Task

Write middleware that takes State<Arc<AtomicUsize>> (via from_fn_with_state) and stamps each response with an x-request-id header whose value is an increasing number. Curl the same route three times and watch the ids climb: 1, 2, 3 — every request a numbered ticket at the deli counter of your API.

## Starter

```rust
use std::sync::{Arc, atomic::{AtomicUsize, Ordering}};
use axum::{extract::{Request, State}, middleware::Next, response::Response};

async fn stamp(State(c): State<Arc<AtomicUsize>>, req: Request, next: Next) -> Response { todo!() }
```

## Hints

- from_fn_with_state(state, stamp) is the layer; plain from_fn cannot see your state.
- Insert into response.headers_mut() after awaiting next.run.
- HeaderValue::from(id_number) does not exist — format the number into a String first, then HeaderValue::from_str or from_static's dynamic cousin.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


