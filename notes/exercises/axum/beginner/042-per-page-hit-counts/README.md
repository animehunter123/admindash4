
# 042 — Every Page Keeps Score

## Concept

A HashMap inside shared state can track separate counters per key, combining Path extraction with mutable state.

## Task

Build a hit tracker: state is Arc<Mutex<HashMap<String, u64>>>. GET /hit/{page} increments that page's counter and returns "<page> has been hit N times." Different pages keep independent scores; /hit/home and /hit/about must not share a number.

## Starter

```rust
use std::{collections::HashMap, sync::{Arc, Mutex}};
type Hits = Arc<Mutex<HashMap<String, u64>>>;

async fn hit(
    axum::extract::State(h): axum::extract::State<Hits>,
    axum::extract::Path(page): axum::extract::Path<String>,
) -> String { todo!() }
```

## Hints

- The entry API — map.entry(page).or_insert(0) — then increment through the returned &mut.
- Clone or move the page name carefully: entry() wants ownership, your format! wants it too.
- State comes before Path in the signature; only body extractors have ordering rules, but convention helps.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


