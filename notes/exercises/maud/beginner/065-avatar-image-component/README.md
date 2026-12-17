
# 065 — Tiny Face, Big Responsibility

## Concept

A component function can combine an img with fallback logic in one partial.

## Task

Write fn avatar(name: &str, url: Option<&str>) -> Markup: with Some(url) render an img.avatar, with None render a span.avatar-initial showing the name's first letter.

## Starter

```rust
use maud::{html, Markup};
fn avatar(name: &str, url: Option<&str>) -> Markup {
    // TODO: @match url or @if let
}
```

## Hints

- @if let Some(u) = url handles the photo case; @else the fallback.
- The first letter can be computed with chars().next() before the macro.
- Both branches share the avatar class for consistent sizing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


