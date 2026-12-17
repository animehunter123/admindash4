
# 059 — Hints Inside the Box

## Concept

placeholder shows ghost text; required is a bare boolean attribute.

## Task

Render a title input with placeholder "Post title…" and the required attribute written directly, for a form that refuses to stay silent and empty.

## Starter

```rust
use maud::{html, Markup};
fn title_field() -> Markup {
    // TODO: input with placeholder and bare required
}
```

## Hints

- A bare attribute is written as just its name, with no =value.
- placeholder text never submits — it is decoration.
- Combine with name and type on the same void element.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


