
# 020 — The Forbidden Button

## Concept

The disabled attribute is toggled from state to make a button inert.

## Task

Render a Save button that is disabled while a saving flag is true and enabled otherwise — no double-clicking your way to two copies.

## Starter

```rust
use maud::{html, Markup};
fn save_button(saving: bool) -> Markup {
    // TODO: button disabled[saving]
}
```

## Hints

- Use the bracket toggle form on the disabled attribute.
- The button label can change with the same flag later — for now keep it fixed.
- Verify both flag values in the rendered string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


