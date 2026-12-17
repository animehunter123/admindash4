
# 048 — Prefilled and Proud

## Concept

An input's current value is its value attribute, spliced from data.

## Task

Given a current username, render a text input whose value is prefilled with it for an edit-profile form — no retyping your own name like a stranger.

## Starter

```rust
use maud::{html, Markup};
fn edit_name(current: &str) -> Markup {
    // TODO: input type="text" name="name" value=(current)
}
```

## Hints

- value=(current) splices and escapes the attribute.
- Escaping in attributes stops a quote in the value breaking out.
- Pair the input with a label for accessibility.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


