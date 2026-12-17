
# 055 — Only One Winner

## Concept

Radio inputs sharing a name form a group; checked marks the chosen one.

## Task

Render three size radios (s, m, l) sharing name size, with m checked by default — the porridge temperature of t-shirt options.

## Starter

```rust
use maud::{html, Markup};
fn sizes() -> Markup {
    // TODO: three inputs type="radio" name="size"
}
```

## Hints

- Same name on all three makes the browser enforce single choice.
- Each radio needs its own distinct value attribute.
- Toggle checked with a comparison or a literal true for the default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


