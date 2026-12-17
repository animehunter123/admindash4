
# 098 — Alphabetical Neighborhoods

## Concept

Pre-grouped data renders as heading-plus-list sections in a nested loop.

## Task

Given Vec<(char, Vec<String>)> groups, render for each group an h3 with the letter and a ul of its names — a phone book for very organized gnomes.

## Starter

```rust
use maud::{html, Markup};
fn directory(groups: &[(char, Vec<String>)]) -> Markup {
    // TODO: @for (letter, names) in groups { h3, ul { @for } }
}
```

## Hints

- This is the nested-loop pattern from exercise 32 with a char heading.
- A char splices as a single character of text.
- Grouping happens in Rust before the template — Maud just renders it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


