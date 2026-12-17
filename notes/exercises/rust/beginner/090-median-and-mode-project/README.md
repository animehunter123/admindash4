
# 090 — Project: Median and Mode

## Concept

Project combining Vec sorting, indexing, and HashMap frequency counting (the Rust Book chapter 8 classic).

## Task

Given a Vec of thirteen integers, compute and print the median after sorting a copy, and the mode using a HashMap of counts — handling the data exactly as the classic exercise intends.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let mut numbers = vec![7, 3, 9, 3, 1, 3, 8, 5, 2, 9, 3, 6, 4];
    // TODO: median from a sorted copy, mode from counts
}
```

## Hints

- Sort a clone so the original order survives for the mode pass.
- The median of an odd-length list is the middle index.
- For mode, track the (value, count) pair with the highest count while iterating the map.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


