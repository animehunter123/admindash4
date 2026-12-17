
# 045 — Rectangle Fields at Work

## Concept

Struct data can be passed to functions that compute from its fields.

## Task

Define a Rectangle with width and height, write an area function taking &Rectangle, and report the area of a poster and of a postage stamp.

## Starter

```rust
struct Rectangle { width: u32, height: u32 }
fn area(rect: &Rectangle) -> u32 {
    // TODO: multiply the fields
}
fn main() {}
```

## Hints

- Borrow the rectangle; area does not need to own it.
- rect.width reads a field through the reference.
- Two instances, two calls, two printed areas.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


