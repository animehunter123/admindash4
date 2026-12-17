
# 070 — entry Counts the Words

## Concept

The entry API with or_insert inserts only when a key is absent — the counting pattern.

## Task

Count how often each word appears in 'the crab and the crabby cat' by splitting on whitespace and using entry().or_insert(0), then print the counts map.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let text = "the crab and the crabby cat";
    let mut counts = HashMap::new();
    // TODO: loop over split_whitespace and count
}
```

## Hints

- text.split_whitespace() yields &str words.
- or_insert returns a mutable reference to the stored count.
- *count += 1 through that reference does the tallying.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


