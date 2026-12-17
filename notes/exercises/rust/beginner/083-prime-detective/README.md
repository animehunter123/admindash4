
# 083 — Prime Detective

## Concept

A helper function returning bool, using an early return inside a loop.

## Task

Write is_prime that checks divisibility up to the number's square-root-ish range (n/2 is fine here), then print every prime between 2 and 50 on one line.

## Starter

```rust
fn is_prime(n: u32) -> bool {
    // TODO: try divisors, return false early
}
fn main() {}
```

## Hints

- Finding any divisor lets you return false immediately.
- If the loop finishes, return true as the final expression.
- Numbers below 2 are not prime — handle them first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


