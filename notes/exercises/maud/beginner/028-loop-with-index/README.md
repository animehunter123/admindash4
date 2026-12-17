
# 028 — Numbered Contestants

## Concept

enumerate() in a @for gives (index, item) pairs for numbering.

## Task

Render an ol-style numbered list manually: each li shows its 1-based position and name, for a queue of robots waiting for oil changes.

## Starter

```rust
use maud::{html, Markup};
fn queue(names: &[&str]) -> Markup {
    // TODO: @for (i, name) in names.iter().enumerate()
}
```

## Hints

- Destructure the tuple in the @for pattern.
- Splice (i + 1) for human-friendly numbering.
- A plain ul plus manual numbers gives you full control of format.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


