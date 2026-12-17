
# 040 — Prove It With a Test

## Concept

Markup::into_string() (via Render) gives a String you can assert on in tests.

## Task

Render a greeting function and write a #[test] asserting the output equals the exact expected HTML string, angle brackets and all.

## Starter

```rust
use maud::{html, Markup};
fn hi(name: &str) -> Markup { html! { p { "Hi " (name) } } }
#[test]
fn it_renders() {
    // TODO: assert_eq!(hi("Ada").into_string(), ...)
}
```

## Hints

- into_string() is available through maud's Render trait — Markup has it directly.
- Write the expected string exactly, including tags.
- A failing diff shows you precisely what Maud emitted.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


