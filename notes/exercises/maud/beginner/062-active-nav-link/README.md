
# 062 — You Are Here

## Concept

A conditional class marks the link matching the current page.

## Task

Given nav items and the current path, render the links with class active added only to the one whose href equals current — a map with a big red dot.

## Starter

```rust
use maud::{html, Markup};
fn nav(items: &[(&str, &str)], current: &str) -> Markup {
    // TODO: a.active[href == current] shorthand toggle, or @if
}
```

## Hints

- A class can be toggled: a.active[condition] using admindash4's pattern.
- Alternatively branch with @if around two anchor variants — compare the outputs.
- Only the matching link should carry the class in your test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


