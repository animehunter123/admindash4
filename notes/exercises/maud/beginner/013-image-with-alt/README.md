
# 013 — A Cat Picture, Responsibly

## Concept

img is a void element taking src and alt attributes.

## Task

Render an img for /static/cat.png with alt text describing the cat, because screen readers cannot appreciate whiskers directly.

## Starter

```rust
use maud::{html, Markup};
fn cat_pic() -> Markup {
    // TODO: img src=... alt=...
}
```

## Hints

- img takes attributes but no braces or children.
- Write both attributes in any order after the tag name.
- Alt text is a plain string attribute value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


