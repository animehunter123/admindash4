
# 080 — Separators Without the Trailing One

## Concept

Joining items with separators in markup (commas, middots, hr) needs index awareness: separator BETWEEN items only — via enumerate + conditional, or by building fragments and splicing.

## Task

Render an author byline 'Ana · Bo · Cy' and a tag line 'rust, axum, maud' from slices, with separators only between items, handling 0, 1, and many items. Do it two ways: enumerate+@if inside one template, and a Rust helper that builds a single String for the plain-text case — and note when each is right.

## Starter

```rust
use maud::{html, Markup};
fn byline(names: &[String]) -> Markup {
    html! { // TODO: @for (i, n) in names.iter().enumerate() { @if i > 0 { " · " } (n) }
    }
}
```

## Hints

- Separator BEFORE every item except the first beats 'after except last' — no length juggling.
- For link items, the separator must sit outside the <a> — structure the loop body accordingly.
- The String helper is just names.join(" · ") spliced escaped — right when items are plain text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


