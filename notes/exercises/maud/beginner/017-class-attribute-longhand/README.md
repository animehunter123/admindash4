
# 017 — The Long Way Round

## Concept

Classes can also be written as a normal class="..." attribute or a spliced expression.

## Task

Given a theme string, render a div whose class attribute is spliced from the variable, e.g. theme-dark, for a page that changes outfits at runtime.

## Starter

```rust
use maud::{html, Markup};
fn themed(theme: &str) -> Markup {
    // TODO: div class=(theme)
}
```

## Hints

- class=(expr) works like any other dynamic attribute.
- Do not mix shorthand and a class attribute on the same element carelessly — pick one.
- A format! expression can build compound class strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


