
# 009 — No Closing Invitation

## Concept

Void elements (br, hr, img, input, meta, link) have no contents block and no closing tag.

## Task

Render a p, then an hr, then another p with a br inside it — a poem rudely interrupted by a horizontal rule.

## Starter

```rust
use maud::{html, Markup};
fn poem() -> Markup {
    // TODO: p, hr, p with br — voids get no {}
}
```

## Hints

- Write a void element as just its name, with no braces after it.
- Attributes may still follow a void element's name.
- If the compiler complains about a block, check your voids first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


