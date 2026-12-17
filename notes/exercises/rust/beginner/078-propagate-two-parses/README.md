
# 078 — Two Parses, One ?

## Concept

Chaining fallible steps in one function propagates the first Err automatically with ?.

## Task

Write add_inputs taking two &str values and returning Result<i32, ParseIntError>: parse both with ?, return their sum in Ok. Print results for ('2', '3') and ('2', 'x').

## Starter

```rust
use std::num::ParseIntError;
fn add_inputs(a: &str, b: &str) -> Result<i32, ParseIntError> {
    // TODO: parse both with ?, Ok the sum
}
fn main() {}
```

## Hints

- Each parse gets its own ? on its own line.
- If the first parse fails, the second never runs.
- main prints the Result with {:?} to see Ok and Err shapes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


