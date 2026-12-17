
# 005 — Maths in a Template

## Concept

Any Rust expression can be spliced, not just variables: (a + b).

## Task

Given apples and oranges counts, render a p that shows the total fruit count computed inside the splice.

## Starter

```rust
use maud::{html, Markup};
fn fruit(apples: u32, oranges: u32) -> Markup {
    // TODO: splice the sum
}
```

## Hints

- Put the whole arithmetic expression inside one pair of parentheses.
- Numbers implement Maud's rendering — they splice as their digits.
- Keep the label text as a separate string literal.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


