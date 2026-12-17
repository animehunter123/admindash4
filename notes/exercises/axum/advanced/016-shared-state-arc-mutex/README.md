
# Axum 016 - Shared Mutable State: Arc<Mutex<Store>>

> Track: Axum · Exercise 16 of 25 · Hints only - no solutions.

## Concept

Real apps mutate state: wrap the store in Arc<Mutex<...>> (or RwLock), clone the Arc into State, lock briefly per request. Lock scope is the whole game - never hold a guard across heavy work or awaits.

## Task

Build a store: struct Store { titles: Vec<String> }, state Arc<Mutex<Store>>, POST /titles pushes (Form or Json), GET /titles lists joined titles. Test two posts then a get.

## Starter snippet

```rust
use std::sync::{Arc, Mutex};
struct Store { titles: Vec<String> }
// TODO: post + get handlers sharing state
```

## Hints

- Lock, mutate, drop the guard - all inside the handler, no await in between.
- Mutex poisoning: unwrap is acceptable in exercises; note what it means.

## Check yourself

Posts accumulate and GET shows both titles in order.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


