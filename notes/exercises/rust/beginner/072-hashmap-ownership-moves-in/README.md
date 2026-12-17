
# 072 — Keys That Move In

## Concept

Inserting owned Strings into a HashMap moves them; the map becomes their owner.

## Task

Create two String variables for a player and their guild, insert them as a key-value pair, and add a comment explaining why printing the original variables afterwards fails.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let player = String::from("Figa");
    let guild = String::from("Borrowers");
    // TODO: insert and note the move
}
```

## Hints

- Types that are Copy (like &str) are copied in; Strings are moved in.
- Insert with roster.insert(player, guild); and watch ownership change hands.
- Borrowing with &player at insert time would keep the originals alive — a design choice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


