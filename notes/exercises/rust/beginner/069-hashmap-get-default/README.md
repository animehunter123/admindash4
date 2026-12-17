
# 069 — Look It Up, Politely

## Concept

HashMap get returns Option; copied() plus unwrap_or supplies a default.

## Task

From your scoreboard, look up a real team and a fictional one, converting each lookup into a plain score with 0 for the missing team, and print both.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let mut scores = HashMap::new();
    scores.insert("Crabs", 12);
    // TODO: get both teams with a default of 0
}
```

## Hints

- get takes &key and returns Option<&i32>.
- .copied() turns Option<&i32> into Option<i32>.
- unwrap_or(0) unwraps the value or falls back to 0.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


