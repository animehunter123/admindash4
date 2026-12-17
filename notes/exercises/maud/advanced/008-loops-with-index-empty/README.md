
# Maud 008 - Loops: Index, Empty State & Separators

> Track: Maud · Exercise 8 of 25 · Hints only - no solutions.

## Concept

Real lists need numbering, an empty-state message, and sometimes separators. Combine @for with enumerate(), an @if around the loop for emptiness, and conditionals inside for first/last styling.

## Task

Render a numbered board list: ol with "1. Title" style items from &[String]; when the slice is empty render p.empty { "No posts yet." } instead. Give the last item a last class.

## Starter snippet

```rust
use maud::{html, Markup};
fn board(titles: &[String]) -> Markup { html!{ /* TODO */ } }
```

## Hints

- items.iter().enumerate() gives (i, item) inside @for.
- Compare i + 1 == titles.len() for the last item.

## Check yourself

Empty input shows the empty state; 3 items are numbered with last classed.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


