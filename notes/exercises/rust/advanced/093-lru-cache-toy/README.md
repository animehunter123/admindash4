
# 093 — Mini-Project: A Toy Cache

## Concept

A simple cache pairs a HashMap for lookup with a Vec/VecDeque tracking recency; eviction removes the least-recently-used key when capacity is exceeded.

## Task

Build a Cache<K, V> with capacity 3 for memoizing page renders: get() returns a clone and marks the key recent, put() evicts the stalest entry when full. It doesn't need to be O(1) — clarity wins — but eviction order must be provably correct in tests.

## Starter

```rust
use std::collections::HashMap;
struct Cache<K, V> { cap: usize, map: HashMap<K, V>, order: Vec<K> }
// TODO: get(&mut self, k) -> Option<V>, put(k, v) with eviction
```

## Hints

- order as a Vec: on access, remove the key and push it to the back (most recent).
- Evict from the front of order when map.len() exceeds cap after a put.
- Bounds needed: K: Eq + Hash + Clone, V: Clone — let the compiler tell you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


