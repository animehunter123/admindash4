
# 003 — Boxes Inside Boxes

## Concept

Elements nest by placing one element inside another element's braces.

## Task

Render a div wrapping a p that wraps a strong word, like a gift box inside a gift box inside a gift box.

## Starter

```rust
use maud::{html, Markup};
fn nested() -> Markup {
    // TODO: div > p > strong
}
```

## Hints

- Open the outer element's braces, then write the inner element inside them.
- A string and an element can sit side by side inside the same parent.
- Check every opening brace has a closing brace.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


