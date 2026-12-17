
# Rust 018 - collect, fold, sum & Partition

> Track: Rust · Exercise 18 of 25 · Hints only - no solutions.

## Concept

Beyond collect into Vec, iterators collect into HashMap/String, fold into any accumulator, and partition into two collections. Choosing the consumer is most of iterator fluency.

## Task

Build: (1) a HashMap<String, usize> tag -> count from a list of tag lists using fold, (2) a comma-joined string of titles with fold or collect+join, (3) partition titles into (with_url, without) using placeholder data.

## Starter snippet

```rust
use std::collections::HashMap;
fn main() {
    let tag_lists: Vec<Vec<String>> = vec![vec!["rust".into(),"web".into()], vec!["rust".into()]];
    // TODO: counts, joined titles, partition
}
```

## Hints

- fold starts from an initial accumulator: fold(HashMap::new(), |mut acc, ...| {...}).
- collect into HashMap works from an iterator of (K, V) pairs.

## Check yourself

Tag counts are rust:2, web:1; joined string and partition are correct.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


