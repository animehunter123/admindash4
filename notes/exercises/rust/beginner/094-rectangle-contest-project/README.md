
# 094 — Project: Rectangle Contest

## Concept

Project combining structs, methods, Vec iteration and finding a maximum by a computed key.

## Task

Enter five rectangles into a Vec, use your area method to crown the largest poster, and print the winner's dimensions and area. Ties go to the first contestant — note that in a comment.

## Starter

```rust
struct Rectangle { width: u32, height: u32 }
impl Rectangle { fn area(&self) -> u32 { self.width * self.height } }
fn main() {
    // TODO: build the Vec, track the biggest by area
}
```

## Hints

- Keep a reference to the current champion and compare area() each round.
- Start the champion as the first element via indexing or iter().
- Print the winner's fields, not just the area.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


