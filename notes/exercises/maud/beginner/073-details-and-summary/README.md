
# 073 — Click to Reveal

## Concept

details/summary give expandable sections with no JavaScript; the open attribute toggles state.

## Task

Render a details block whose summary says Advanced settings and whose body holds a p, with open toggled by a given bool — settings hiding behind a polite curtain.

## Starter

```rust
use maud::{html, Markup};
fn advanced(open: bool) -> Markup {
    // TODO: details open[open] { summary {} p {} }
}
```

## Hints

- summary must be the first child of details.
- open takes the bracket toggle form.
- The rest of the content follows the summary as siblings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


