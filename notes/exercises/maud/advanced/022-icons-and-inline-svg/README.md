
# Maud 022 - Inline SVG & Icon Buttons

> Track: Maud · Exercise 22 of 25 · Hints only - no solutions.

## Concept

Icon buttons are markup + attributes: an svg (constant, trusted) inside a button/a with aria-label for accessibility and a title for tooltips. Text-free buttons without labels are an accessibility bug.

## Task

Write fn icon_button(icon_name: &str, label: &str, href: &str) -> Markup using your safe icon() from exercise 015, rendering an a.icon-btn with aria-label=(label) and the icon. Render edit/delete/shield buttons.

## Starter snippet

```rust
use maud::{html, Markup};
// Reuse icon() from exercise 015.
// TODO: icon_button
```

## Hints

- aria-label carries the accessible name since the button has no visible text.
- label is a normal splice - escaped, as it should be.

## Check yourself

Three icon buttons render with distinct labels and hrefs.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


