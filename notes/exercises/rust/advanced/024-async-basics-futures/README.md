
# Rust 024 - Async Basics: Futures & await

> Track: Rust · Exercise 24 of 25 · Hints only - no solutions.

## Concept

An async fn returns a future - inert until awaited/polled by a runtime (tokio in admindash4). .await yields without blocking the thread. Blocking calls inside async code stall the runtime.

## Task

In a tokio scratch project: write async fn fake_fetch(id: u64) -> String, call two fetches sequentially with .await, then concurrently with tokio::join!, printing both results. Comment where execution can switch tasks.

## Starter snippet

```rust
// Cargo: tokio = { version = "1", features = ["full"] }
// #[tokio::main] async fn main() { ... }
```

## Hints

- An async fn does nothing until awaited - call that out if a result 'never runs'.
- join! polls both futures on one task; spawning is a separate step.

## Check yourself

Both styles print both results; comment identifies the await points.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


