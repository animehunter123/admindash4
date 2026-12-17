
# 028 — The Entry API Bouncer

## Concept

HashMap's entry(key).or_insert_with / and_modify API checks a key once instead of the contains-then-insert double lookup.

## Task

Count tag frequencies across a pile of bookmark titles and tags for a Tag Cloud page, using only the entry API — no contains_key anywhere. Return the counts sorted by frequency descending, then alphabetically.

## Starter

```rust
use std::collections::HashMap;
fn tag_counts(tags: &[Vec<String>]) -> HashMap<String, usize> {
    todo!() // TODO: entry API only
}
```

## Hints

- *counts.entry(tag).or_insert(0) += 1 is the classic one-liner shape.
- or_insert_with takes a closure — handy when the default is expensive to build.
- Sort by collecting into a Vec of (String, usize) and sort_by with a two-key comparison.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


