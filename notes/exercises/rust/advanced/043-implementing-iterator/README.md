
# 043 — Build Your Own Iterator

## Concept

Implementing Iterator means writing one method — next(&mut self) -> Option<Self::Item> — and every adapter comes free.

## Task

Create a Countdown iterator that yields n down to 1 then None forever, and a PageNumbers iterator yielding (page, total) pairs. Prove the freebies work by using map, filter, and collect on them in tests.

## Starter

```rust
struct Countdown { next: u32 }
impl Iterator for Countdown {
    type Item = u32;
    fn next(&mut self) -> Option<u32> { todo!() }
}
```

## Hints

- Return None once exhausted, and keep returning None — fused behavior is expected.
- Guard against decrementing past zero: check before you subtract.
- Once next works, .map(), .filter(), .sum() all work — test one to feel it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


