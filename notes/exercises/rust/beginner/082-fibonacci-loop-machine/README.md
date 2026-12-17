
# 082 — Fibonacci Loop Machine

## Concept

Updating paired mutable variables in a loop to generate a sequence.

## Task

Write a function returning the nth Fibonacci number using a loop with two running variables, and print the first ten numbers by calling it in a range loop.

## Starter

```rust
fn fib(n: u32) -> u32 {
    // TODO: loop with a, b and a temp swap
}
fn main() {}
```

## Hints

- Keep (a, b) as the current pair; each step advances both.
- A tuple assignment can swap-and-advance in one line.
- Handle n of 0 and 1 before the loop gets clever.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


