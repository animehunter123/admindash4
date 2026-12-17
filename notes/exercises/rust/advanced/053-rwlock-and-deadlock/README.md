
# 053 — RwLock and the Deadlock Detective

## Concept

RwLock allows many readers or one writer; deadlock happens when locks are taken in inconsistent order or a thread re-locks what it holds.

## Task

Build a settings store on Arc<RwLock<HashMap<String, String>>> with many reader threads and one writer. Then, in a separate clearly-labeled experiment binary or test, create a two-Mutex deadlock with reversed lock order, observe the hang with a timeout, and fix it by imposing a global lock order.

## Starter

```rust
use std::{collections::HashMap, sync::RwLock};
struct Settings { inner: RwLock<HashMap<String, String>> }
// TODO: get(&self, key) -> Option<String> and set(&self, key, value)
```

## Hints

- read() guards can coexist; write() is exclusive — prefer read for pure lookups.
- Deadlock needs no error message: the program just stops, which is your clue.
- Consistent ordering (always lock A before B) is the standard prevention.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


