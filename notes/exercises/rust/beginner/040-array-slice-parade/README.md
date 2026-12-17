
# 040 — Slice Parade

## Concept

Functions taking &[i32] accept slices of arrays and Vecs alike.

## Task

Write a sum_slice function taking &[i32] and returning the total. Feed it a whole array, then just the middle three elements as a slice, printing both totals.

## Starter

```rust
fn sum_slice(numbers: &[i32]) -> i32 {
    // TODO: total the elements
}
fn main() {
    let scores = [10, 20, 30, 40, 50];
}
```

## Hints

- A slice parameter is written &[i32].
- Pass &scores for everything, &scores[1..4] for the middle.
- Iterate the slice with for n in numbers and accumulate.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


