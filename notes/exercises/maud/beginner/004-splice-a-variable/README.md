
# 004 — Your Name Here

## Concept

A value is spliced into markup with parentheses: (value).

## Task

Given a name variable, render p { "Welcome, " (name) "!" } style greeting for a cat hotel check-in desk.

## Starter

```rust
use maud::{html, Markup};
fn greet(name: &str) -> Markup {
    // TODO: splice name into a p
}
```

## Hints

- Parentheses around a variable splice its value.
- String literals and splices can be neighbors inside one element.
- Borrowed &str values splice fine — no clone needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


