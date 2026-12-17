
# 052 — Arc<Mutex<T>>: The Sequel

## Concept

Arc is Rc for threads (atomic counts), Mutex is RefCell for threads (runtime locking) — together they share mutable state safely across threads.

## Task

Rebuild exercise 47's view counter for a multi-threaded server: an Arc<Mutex<HashMap<String, usize>>> shared by five threads each recording 100 post views, then print the totals. Keep lock scopes tiny and never hold a lock while joining.

## Starter

```rust
use std::{collections::HashMap, sync::{Arc, Mutex}, thread};
fn main() {
    let counts = Arc::new(Mutex::new(HashMap::new()));
    // TODO: clone Arc per thread, lock, increment, join all
}
```

## Hints

- Arc::clone(&counts) per thread, moved into each closure.
- let mut guard = counts.lock().unwrap(); — the guard derefs to the HashMap.
- Drop the guard before any expensive work: scope it in a block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


