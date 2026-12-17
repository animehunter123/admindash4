
# 052 — Preselected Destiny

## Concept

The selected attribute on an option, toggled by state, marks the current choice.

## Task

Given the current theme string, render the theme select with selected toggled onto the matching option only.

## Starter

```rust
use maud::{html, Markup};
fn theme_picker(current: &str) -> Markup {
    // TODO: option selected[current == "dark"] style toggles
}
```

## Hints

- Toggle each option with a comparison expression in brackets.
- Exactly one option should end up selected.
- Compare against each option's value string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


