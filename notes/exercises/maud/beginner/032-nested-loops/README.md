
# 032 — Shelves of Jars

## Concept

@for blocks nest: an inner loop renders per outer item.

## Task

Given shelves, each with a name and a Vec of jar labels, render a section per shelf containing a ul of its jars — a pantry inventory of alarming preserves.

## Starter

```rust
use maud::{html, Markup};
struct Shelf { name: String, jars: Vec<String> }
fn pantry(shelves: &[Shelf]) -> Markup {
    // TODO: outer @for, inner @for
}
```

## Hints

- The inner @for iterates a field of the outer loop variable.
- Headings belong to the outer block; list items to the inner.
- Keep braces matched by indenting as you nest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


