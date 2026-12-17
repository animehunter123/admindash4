
# 067 — Classy and Conditional

## Concept

Compound class strings are built with format! and spliced as one class attribute.

## Task

Given pinned and protected flags, build a class string starting with post plus pin and lock when the flags hold, and render a div with it — a bouncer deciding which badges show.

## Starter

```rust
use maud::{html, Markup};
fn post_classes(pinned: bool, locked: bool) -> Markup {
    // TODO: @let cls = format!(...) or build before html!
}
```

## Hints

- Compute the string in Rust before or with @let, then class=(cls).
- Push optional pieces conditionally onto a base string.
- Keep exactly one space between class names.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


