
# 096 — Project: Module Toolbox

## Concept

Project combining two modules with pub functions called from main via paths and use.

## Task

Build a toolbox with a measure module (celsius_to_fahrenheit) and a shout module (make_loud appending '!'), bring both into scope with use, and use them to announce today's temperature, loudly.

## Starter

```rust
mod measure { // TODO: pub fn celsius_to_fahrenheit
}
mod shout { // TODO: pub fn make_loud(text: &str) -> String
}
// TODO: use statements
fn main() {}
```

## Hints

- Each module needs pub on the function you call from main.
- use crate::measure::celsius_to_fahrenheit; works at the top of a single file.
- make_loud can format! its input plus the punctuation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


