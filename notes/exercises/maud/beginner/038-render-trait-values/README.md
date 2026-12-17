
# 038 — Numbers and Bools Can Talk

## Concept

Maud renders many types directly: numbers, bools, chars, and &str all splice.

## Task

Render a stats line showing a u32 count, an f64 rating, and a bool online flag, each spliced from variables for a server-status card.

## Starter

```rust
use maud::{html, Markup};
fn stats(count: u32, rating: f64, online: bool) -> Markup {
    // TODO: one p, three splices with labels
}
```

## Hints

- No to_string() needed — splice the values directly.
- Separate values with string literals so the line reads well.
- If a type refuses to render, check maud's Render implementations for it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


