
# 061 — A Nav Is Just a List

## Concept

Navigation markup is a nav wrapping a ul of anchor items.

## Task

Given Vec<(String, String)> of (label, href) pairs, render a nav with one linked li per pair — the skeleton of admindash4's sidebar.

## Starter

```rust
use maud::{html, Markup};
fn nav(items: &[(String, String)]) -> Markup {
    // TODO: nav { ul { @for (label, href) } }
}
```

## Hints

- The anchor lives inside the li, the li inside the ul, the ul inside nav.
- href splices from the pair's second field.
- Destructure tuples in the @for pattern to keep splices short.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


