
# 091 — Notes for the JavaScript

## Concept

data-* attributes carry ids and flags from server markup to client scripts.

## Task

Render a list of widget buttons each with data-widget-id spliced from its id, like admindash4's widget buttons, so a script can tell which button was poked.

## Starter

```rust
use maud::{html, Markup};
fn widget_buttons(ids: &[u64]) -> Markup {
    // TODO: @for id in ids { button data-widget-id=(id) }
}
```

## Hints

- data-widget-id is written literally as the attribute name, hyphens included.
- The value splices from the loop variable.
- Attribute names with hyphens need no special Maud syntax.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


