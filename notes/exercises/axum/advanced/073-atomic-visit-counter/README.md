
# 073 — Counting Without a Lock

## Concept

AtomicUsize in shared state counts events lock-free with fetch_add and Ordering choices.

## Task

Add a visit counter as Arc<AtomicUsize> in state, increment it in a home handler, expose GET /stats returning the count as JSON, and test three home visits make stats report 3.

## Starter

```rust
#[derive(Clone)]
struct AppState { visits: Arc<AtomicUsize> /* TODO: plus anything else */ }
async fn stats(State(s): State<AppState>) -> Json<usize> { todo!() }
```

## Hints

- fetch_add(1, Ordering::Relaxed) returns the previous value.
- Relaxed is fine for a lone counter; SeqCst is the conservative default.
- load() in the stats handler reads without incrementing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


