
# 011 — One Char to Rule the Manifest

## Concept

The char type: a single Unicode scalar value in single quotes.

## Task

Print a three-line shipping manifest where each line pairs a label with a single char: a crab, a star, and the letter Z for the sleepy crate.

## Starter

```rust
fn main() {
    let crab = '🦀';
    // TODO: add a star and a Z, then print three lines
}
```

## Hints

- char uses single quotes; double quotes make a string.
- One char can be a whole emoji, not just ASCII.
- Each manifest line can interpolate its char with {}.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


