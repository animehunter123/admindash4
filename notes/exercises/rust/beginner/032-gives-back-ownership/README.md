
# 032 — The Generous Factory

## Concept

A function can create a value and return it, transferring ownership to the caller.

## Task

Write a factory function that builds a String naming a fresh robot and returns it. Call it twice in main and introduce both robots.

## Starter

```rust
fn make_robot() -> String {
    // TODO: build and return a String
}
fn main() {}
```

## Hints

- The return type is String, not &str.
- The created String is the function's final expression.
- Each call hands the caller a brand-new owner.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


