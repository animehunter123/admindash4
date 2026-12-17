
# 075 — The ? Express

## Concept

The ? operator returns early on Err and unwraps Ok, replacing match boilerplate.

## Task

Write a function returning Result<i32, std::num::ParseIntError> that parses a string and doubles it using ?, then print its result for '21' and for 'oops' from main with debug formatting.

## Starter

```rust
fn double_from(text: &str) -> Result<i32, std::num::ParseIntError> {
    // TODO: let n = text.parse::<i32>()?; then Ok(...)
}
fn main() {}
```

## Hints

- ? only works inside functions that return Result (or Option).
- After ?, you hold the plain value, not the wrapper.
- Wrap the success path in Ok(...) to match the return type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


