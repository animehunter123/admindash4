
# 046 — Methods in an impl Block

## Concept

Methods are functions inside impl that take &self as their first parameter.

## Task

Give Rectangle an impl block with an area method and a can_hold method that checks whether another rectangle fits inside it, then test a suitcase against a sandwich.

## Starter

```rust
struct Rectangle { width: u32, height: u32 }
impl Rectangle {
    // TODO: fn area(&self) and fn can_hold(&self, other: &Rectangle)
}
fn main() {}
```

## Hints

- Method calls use dot syntax: rect.area().
- &self borrows the instance the method was called on.
- can_hold compares both dimensions with &&.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


