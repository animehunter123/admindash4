
# 069 — A Trusted Little Icon

## Concept

A compile-time constant SVG string is a safe PreEscaped candidate because you wrote it.

## Task

Define const STAR: &str holding a tiny inline svg, then render a button that splices PreEscaped(STAR) beside the label Favorite.

## Starter

```rust
use maud::{html, Markup, PreEscaped};
const STAR: &str = "<svg></svg>"; // replace with a small real svg
fn fav_button() -> Markup {
    // TODO: button { (PreEscaped(STAR.to_string())) " Favourite" }
}
```

## Hints

- Constants you author are the textbook safe PreEscaped case.
- Splice the icon and the text as siblings inside the button.
- Add aria-label or visible text so the icon is not the only clue.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


