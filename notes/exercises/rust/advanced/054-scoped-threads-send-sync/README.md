
# 054 — Scoped Threads Borrow Politely

## Concept

thread::scope lets spawned threads borrow stack data safely because the scope joins them all before it ends; Send/Sync marker traits govern what may cross or be shared.

## Task

Use thread::scope to split a borrowed &[i32] into halves and compute both halves' sums in parallel without cloning or Arc. In comments, explain why plain spawn rejected the borrow and what scope guarantees instead.

## Starter

```rust
fn parallel_sum(xs: &[i32]) -> i32 {
    let (left, right) = xs.split_at(xs.len() / 2);
    std::thread::scope(|s| {
        // TODO: spawn two scoped threads, join, add
        todo!()
    })
}
```

## Hints

- Scoped threads may capture references because scope won't return until they finish.
- join inside the scope gives you each thread's return value.
- split_at panics on non-char-boundary only for strings — for slices just mind the midpoint.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


