
# 093 — Project: Temperature Log Book

## Concept

Project combining a Vec of float readings, helper functions, and Option returns for empty data.

## Task

Store a week of temperature readings, write average, hottest and coldest functions returning Option<f64> (None for an empty log), and print all three stats plus a None demonstration on an empty Vec.

## Starter

```rust
fn average(readings: &[f64]) -> Option<f64> {
    // TODO: None if empty, else Some(sum / len)
}
fn main() {
    let week = vec![18.0, 21.5, 19.0, 23.5, 20.0, 17.5, 22.0];
}
```

## Hints

- Guard the empty case before dividing — division by zero len is the None story.
- hottest/coldest can fold through a loop keeping a running champion.
- Convert len with as f64 for the average division.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


