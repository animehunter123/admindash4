
# 029 — Sorted Shelves and Guest Lists

## Concept

BTreeMap/BTreeSet keep keys sorted on iteration; HashSet gives O(1) membership and set operations like union, intersection, and difference.

## Task

Make an alphabetical index of bookmarks grouped by first letter using a BTreeMap, and a permissions checker that answers 'which of these required tags is this user missing?' with HashSet difference.

## Starter

```rust
use std::collections::{BTreeMap, HashSet};
fn index_by_letter(titles: &[String]) -> BTreeMap<char, Vec<String>> {
    todo!()
}
```

## Hints

- BTreeMap iteration is already sorted — no sort call needed afterwards.
- title.chars().next() gives the first letter; decide what to do with lowercase and digits.
- a.difference(&b) yields items in a but not b, as references.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


