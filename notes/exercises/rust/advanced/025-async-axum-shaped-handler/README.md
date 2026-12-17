
# Rust 025 - Capstone: Async Handler-Shaped Logic

> Track: Rust · Exercise 25 of 25 · Hints only - no solutions.

## Concept

Tie it together: an async function shaped like an admindash4 handler - takes shared state (Arc<Mutex<Data>>), an id, returns Result<Node, String> - using ownership, borrowing, serde types, iterators, and ?.

## Task

Implement async fn get_node(state: Arc<Mutex<Data>>, id: u64) -> Result<Node, String>: lock the data in a short scope (note why holding it across an .await is bad), find the node with an iterator, clone it out, return Ok/Err. Reuse Data/Node from the store exercise. Add a #[tokio::main] main that seeds, inserts, fetches hit and miss.

## Starter snippet

```rust
use std::sync::{Arc, Mutex};
// Reuse Node / Data from exercises 022-023.
// TODO: get_node + main
```

## Hints

- Clone the node out so the lock drops before any await.
- MutexGuard is not a problem if its scope ends before .await - structure for that.

## Check yourself

Hit returns the node, miss returns Err, and no lock is held across an await.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


