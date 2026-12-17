
# 038 — Where the Bounds Live

## Concept

where clauses move heavy trait bounds out of the angle brackets so signatures with several generics stay readable.

## Task

Write a report printer summarise_all<T, U>(items: &[T], header: U) where T: Display + Clone and U: AsRef<str>, plus a stricter version requiring T: Ord to print sorted. Keep the angle brackets empty and let where do the talking.

## Starter

```rust
use std::fmt::Display;
fn summarise_all<T, U>(items: &[T], header: U) -> String
where
    // TODO: bounds here
{ todo!() }
```

## Hints

- Each bound goes on its own line in the where clause for readability.
- AsRef<str> accepts String, &str, and &String — try all three in tests.
- sort() needs Ord; sort_by with a closure is the escape hatch when you only have PartialOrd.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


