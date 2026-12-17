
# 001 — Hello, html!

## Concept

The html! macro turns Rust-like markup syntax into a Markup value.

## Task

Render a single h1 element containing the text Hello, Maud! — your first page heading for a very proud rubber duck.

## Starter

```rust
use maud::{html, Markup};
fn page() -> Markup {
    // TODO: return html! with one h1
}
```

## Hints

- Element syntax is name { contents } inside html!.
- Text inside an element is a quoted string literal.
- The macro result is the return value — no semicolon needed on it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


