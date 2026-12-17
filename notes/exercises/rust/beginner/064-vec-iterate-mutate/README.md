
# 064 — Every Score Gets a Bonus

## Concept

Iterating with &mut lets a loop change each element through a mutable reference.

## Task

Give every score in a mutable Vec a 10-point bonus by iterating mutably and dereferencing, then print the upgraded scores.

## Starter

```rust
fn main() {
    let mut scores = vec![10, 20, 30];
    // TODO: for score in &mut scores { ... }
    println!("{:?}", scores);
}
```

## Hints

- The loop shape is for x in &mut vec — the &mut is essential.
- Inside, *score += 10 writes through the reference.
- Iterating by value would consume the Vec and ruin the final print.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


