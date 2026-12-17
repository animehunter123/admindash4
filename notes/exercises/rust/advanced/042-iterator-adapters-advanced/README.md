
# 042 — Adapter Buffet

## Concept

enumerate, zip, chain, windows, chunks, step_by, take_while, and scan transform iterator shapes without collecting intermediate Vecs.

## Task

Analyze a week's temperature readings: pair days with readings via zip, find the first three-day warming streak with windows(3), and group readings into chunks of 7 for weekly averages — all as lazy chains with a single collect at the end of each.

## Starter

```rust
fn warming_streak(readings: &[i32]) -> Option<usize> {
    todo!() // TODO: windows(3) + position
}
fn weekly_averages(readings: &[f64]) -> Vec<f64> { todo!() }
```

## Hints

- windows(n) yields overlapping slices; chunks(n) yields non-overlapping ones.
- position consumes the iterator and returns the index of the first match.
- scan is fold's iterator-shaped cousin when you need running state plus output.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


