
# 050 — Messages That Carry Cargo

## Concept

Enum variants can hold data of different shapes, like struct variants and tuple variants.

## Task

Define a Message enum with a Quit variant, a Move variant holding x and y fields, and a Write variant holding a String. Construct one of each and store them in variables.

## Starter

```rust
enum Message {
    // TODO: Quit, Move { x: i32, y: i32 }, Write(String)
}
fn main() {
    // TODO: construct all three variants
}
```

## Hints

- Struct-style variants use braces, tuple-style use parentheses.
- Construction mirrors definition: Message::Write(String::from(...)).
- Unused-variable warnings are fine here — prefix names with _ to hush them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


