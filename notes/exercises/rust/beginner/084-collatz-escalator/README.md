
# 084 — Collatz Escalator

## Concept

A while loop with if/else updating a value by two different rules until a stop value.

## Task

Count the Collatz steps from 27 down to 1: halve when even, triple-plus-one when odd. Print the step count and complain cheerfully that 27 took the scenic route.

## Starter

```rust
fn main() {
    let mut n = 27;
    let mut steps = 0;
    // TODO: while n != 1 { apply the rule, count }
}
```

## Hints

- n % 2 == 0 decides which rule applies.
- Both rules run inside the same loop body via if/else.
- The loop condition is simply n not yet being 1.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


