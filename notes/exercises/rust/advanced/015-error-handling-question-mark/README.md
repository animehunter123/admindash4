
# Rust 015 - The ? Operator & Error Types

> Track: Rust · Exercise 15 of 25 · Hints only - no solutions.

## Concept

? returns the error early (converting it via From) and unwraps the success value. Real code defines an error enum or uses Box<dyn Error> instead of String.

## Task

Write fn load_page_size(text: &str) -> Result<usize, Box<dyn std::error::Error>> that trims, parses with ?, and rejects 0 with a custom error. Then write the same logic once without ? to feel the difference (comment which you prefer and why).

## Starter snippet

```rust
use std::error::Error;
fn load_page_size(text: &str) -> Result<usize, Box<dyn Error>> {
    // TODO: use ? at least twice
    todo!()
}
```

## Hints

- ? needs the enclosing function to return a compatible Result.
- Box<dyn Error> accepts many error types via automatic conversion.

## Check yourself

Function compiles with ?, and errors from parse and validation both surface.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


