
# 040 — Counting at Full Speed

## Concept

AtomicUsize with fetch_add replaces a Mutex when the shared state is a single number, trading locks for atomic operations.

## Task

Rebuild the visitor counter with Arc<AtomicUsize>: POST /visit uses fetch_add and returns the new total, GET /count uses load. Then write a comment on when a Mutex is still the right tool (hint: when the value is more than one lonely number).

## Starter

```rust
use std::sync::{Arc, atomic::{AtomicUsize, Ordering}};

type Counter = Arc<AtomicUsize>;
async fn visit(axum::extract::State(c): axum::extract::State<Counter>) -> String { todo!() }
```

## Hints

- fetch_add(1, Ordering::SeqCst) returns the OLD value — your reply probably wants old + 1.
- Relaxed ordering is fine for a pure counter; SeqCst is the safe default while learning.
- The state type is Arc<AtomicUsize>; there is no lock() call anywhere.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


