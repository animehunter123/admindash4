
# 044 — Tuple Struct Paint Pots

## Concept

Tuple structs give a distinct type to unnamed fields accessed by index.

## Task

Define Colour(u8, u8, u8) and Point(i32, i32) tuple structs, mix a sunset color and a treasure point, and print their components by index.

## Starter

```rust
struct Colour(u8, u8, u8);
struct Point(i32, i32);
fn main() {
    // TODO: create both and print their parts
}
```

## Hints

- Construction looks like a function call: Colour(255, 128, 0).
- Access is colour.0, colour.1, colour.2.
- Colour and Point are different types even if shapes matched.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


