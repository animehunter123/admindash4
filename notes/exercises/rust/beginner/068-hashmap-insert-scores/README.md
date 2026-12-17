
# 068 — Scoreboard HashMap

## Concept

HashMap stores key-value pairs; insert adds or replaces an entry.

## Task

Build a scoreboard HashMap from team names to scores, insert three teams, re-insert one team with a corrected score, and print the map to see the correction win.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let mut scores = HashMap::new();
    // TODO: insert three teams, then re-insert one
}
```

## Hints

- Keys here are &str, values are i32 — one type each.
- Inserting an existing key replaces its value silently.
- Print the map with {:?} to inspect all pairs at once.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


