
# 092 — Buttons That Explain Themselves

## Concept

aria-label gives icon-only buttons an accessible name.

## Task

Render an icon button splicing a PreEscaped pencil SVG constant, with aria-label="Edit" and title="Edit" — admindash4's pencil hover button, minus the mystery.

## Starter

```rust
use maud::{html, Markup, PreEscaped};
const PENCIL: &str = "<svg></svg>"; // small real svg
fn edit_button() -> Markup {
    // TODO: button aria-label="Edit" title="Edit" { (PreEscaped(...)) }
}
```

## Hints

- aria-label is an ordinary attribute with a hyphenated name.
- Visible text is absent, so the label attributes carry the meaning.
- Keep the trusted-constant rule: only your own SVG gets PreEscaped.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


