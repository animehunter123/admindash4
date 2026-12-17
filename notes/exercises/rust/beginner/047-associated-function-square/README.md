
# 047 — Square, No Instance Required

## Concept

Associated functions without self are called with :: and often act as constructors.

## Task

Add a square associated function to Rectangle that takes one size and returns a Rectangle with equal sides. Build a tile with it and print its area using your method from before.

## Starter

```rust
struct Rectangle { width: u32, height: u32 }
impl Rectangle {
    // TODO: fn square(size: u32) -> Self
}
fn main() {}
```

## Hints

- No self parameter means it is an associated function.
- Call it as Rectangle::square(5).
- Self is an alias for the type inside its own impl.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


