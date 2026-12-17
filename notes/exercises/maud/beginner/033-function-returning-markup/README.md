
# 033 — A Badge Factory

## Concept

A plain Rust function returning Markup is a reusable partial.

## Task

Write fn badge(text: &str) -> Markup rendering a span.badge, then call it twice from a page function for Admin and Beta labels.

## Starter

```rust
use maud::{html, Markup};
fn badge(text: &str) -> Markup {
    // TODO
}
fn page() -> Markup {
    // TODO: splice (badge("Admin")) and (badge("Beta"))
}
```

## Hints

- The partial is an ordinary function whose body is one html!.
- Call it by splicing its result: (badge("Admin")).
- Markup splices unescaped — it is already-safe HTML.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


