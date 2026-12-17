
# 031 — Do the Maths First

## Concept

@let binds a computed value inside html! for reuse in splices.

## Task

Use @let to compute a total price once and splice it twice (in a p and in a button label) for a shop selling exactly one haunted toaster.

## Starter

```rust
use maud::{html, Markup};
fn shop(price: u32, tax: u32) -> Markup {
    // TODO: @let total = ...; then splice twice
}
```

## Hints

- @let name = expr; ends with a semicolon inside the macro.
- After binding, splice it like any variable: (total).
- Computing once avoids repeating the expression in every splice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


