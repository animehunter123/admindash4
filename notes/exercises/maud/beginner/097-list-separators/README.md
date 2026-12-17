
# 097 — Commas Between Friends

## Concept

Separator rendering branches on position inside a loop (not-first or not-last).

## Task

Render a line of author names separated by commas with no trailing comma, using enumerate and an @if on the index — bylines for a paper written by a committee of cats.

## Starter

```rust
use maud::{html, Markup};
fn byline(names: &[&str]) -> Markup {
    // TODO: @for (i, n) in names.iter().enumerate() { @if i > 0 { ", " } (n) }
}
```

## Hints

- Emit the separator before each item except the first.
- A plain text splice of the name follows the conditional comma.
- Wrap the whole line in a p or span.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


