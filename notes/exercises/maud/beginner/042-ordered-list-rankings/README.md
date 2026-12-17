
# 042 — Podium of Penguins

## Concept

An ol expresses ranking; its items still come from a @for loop.

## Task

Render an ol of the top three penguin names in order, waddling from gold to bronze.

## Starter

```rust
use maud::{html, Markup};
fn podium(names: &[&str]) -> Markup {
    // TODO: ol { @for ... }
}
```

## Hints

- ol needs no manual numbers — the browser counts.
- The loop body is identical in shape to a ul loop.
- Slice order is podium order.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


