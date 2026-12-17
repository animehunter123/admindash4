
# 051 — Nav That Knows Where It Is

## Concept

Active nav state combines a conditional class with aria-current="page" on exactly one item — visual and programmatic state must agree.

## Task

Build nav(items: &[(href, label)], current_path) marking the item whose href equals the current path with .active and aria-current="page", and prefix matches (e.g. /board/123 activates /board) — but '/' must match only exactly, or Home is always active. Encode all three cases in tests.

## Starter

```rust
use maud::{html, Markup};
fn is_active(href: &str, current: &str) -> bool { todo!() }
fn nav(items: &[(&str, &str)], current: &str) -> Markup { todo!() }
```

## Hints

- is_active as a pure fn is separately testable — keep it out of the template.
- Prefix rule: current == href || current.starts_with(&format!("{href}/")) — with href == "/" special-cased.
- aria-current goes on the <a>, alongside the class toggle.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


