
# 050 — Big Text Energy

## Concept

A textarea's value is its element content, not a value attribute.

## Task

Given existing post text, render a textarea named body containing it (escaped) for an edit-post form.

## Starter

```rust
use maud::{html, Markup};
fn editor(existing: &str) -> Markup {
    // TODO: textarea name="body" { (existing) }
}
```

## Hints

- Unlike input, textarea wraps its value in braces.
- A plain splice escapes the text — exactly what stored post bodies need.
- rows and cols are ordinary attributes if you want a bigger box.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


