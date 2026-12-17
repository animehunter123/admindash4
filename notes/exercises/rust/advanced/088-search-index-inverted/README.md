
# 088 — Mini-Project: A Tiny Search Index

## Concept

An inverted index maps each word to the ids containing it (HashMap<String, Vec<Id>>), so queries intersect posting lists instead of scanning every document.

## Task

Build an index over bookmark titles + tags: tokenize (lowercase, split on non-alphanumeric), map word -> node ids, and answer multi-word queries with AND semantics by intersecting id sets. A query word missing from the index must yield an empty result, fast.

## Starter

```rust
use std::collections::{HashMap, HashSet};
struct Index { by_word: HashMap<String, Vec<u64>> }
// TODO: Index::build(nodes: &[Node]) and search(&self, query: &str) -> Vec<u64>
```

## Hints

- Reuse the flatten walk from exercise 82 to visit every node once.
- Avoid duplicate ids in a posting list when a word repeats in one title.
- Intersect starting from the smallest posting list — fewer comparisons.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


