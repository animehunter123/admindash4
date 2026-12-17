
# 029 — Clone the Poster

## Concept

clone() makes a deep copy so both owners stay valid.

## Task

A poster String needs to hang in two halls. Clone it for the second hall, add different stickers to each copy with push_str, and print both final posters.

## Starter

```rust
fn main() {
    let mut poster_a = String::from("Rust Fest");
    // TODO: clone for poster_b, sticker both, print both
}
```

## Hints

- Call .clone() on the original when creating the second binding.
- Both variables need mut if both will be pushed onto.
- After cloning, the two Strings live independent lives.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


