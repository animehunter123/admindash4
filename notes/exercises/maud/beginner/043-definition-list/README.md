
# 043 — Words and Their Meanings

## Concept

A dl pairs dt terms with dd definitions, looped from key-value data.

## Task

Given Vec<(String, String)> glossary pairs, render a dl with a dt and dd per pair — a dictionary for pirate terminology.

## Starter

```rust
use maud::{html, Markup};
fn glossary(pairs: &[(String, String)]) -> Markup {
    // TODO: dl { @for (term, def) in pairs }
}
```

## Hints

- Destructure each tuple in the @for pattern.
- dt and dd are siblings inside the loop block.
- Both values splice escaped like any other text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


