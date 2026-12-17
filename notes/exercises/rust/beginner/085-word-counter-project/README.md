
# 085 — Project: Pocket Word Counter

## Concept

Project combining split_whitespace, HashMap entry counting and iteration.

## Task

Feed a two-sentence review of a crab restaurant (write a fun one) into your word counter, print each word with its count, and also print the total word count.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let review = ""; // TODO: write your review
    // TODO: count, print per-word and total
}
```

## Hints

- Reuse the entry().or_insert(0) pattern from exercise 70.
- A separate total can increment once per word seen.
- Lowercase consistency is optional — note in a comment what 'The' vs 'the' does.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


