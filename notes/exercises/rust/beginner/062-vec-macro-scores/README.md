
# 062 — vec! Instant Podium

## Concept

The vec! macro creates a populated Vec in one expression.

## Task

Create a Vec of five arcade scores with vec!, print the first and third scores by index, and print the whole podium.

## Starter

```rust
fn main() {
    let scores = vec![900, 750, 820, 610, 999];
    // TODO: print index 0, index 2, and all scores
}
```

## Hints

- Indexing a Vec works like indexing an array.
- scores[2] is the third score, not the second.
- An out-of-bounds index would panic — stay inside 0..5.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


