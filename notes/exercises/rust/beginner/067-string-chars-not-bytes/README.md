
# 067 — Chars, Not Bytes

## Concept

Strings are UTF-8 bytes; iterate .chars() for characters and .bytes() for raw bytes, never index by position.

## Task

Take the greeting 'héllo 🦀' and print each char on its own line with its position from enumerate, then print the byte count and char count side by side.

## Starter

```rust
fn main() {
    let greeting = "héllo 🦀";
    // TODO: enumerate chars, print counts
}
```

## Hints

- greeting.chars() iterates Unicode scalar values.
- .chars().count() and .len() give different numbers here — that gap is the lesson.
- enumerate() wraps an iterator with (index, item) pairs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


