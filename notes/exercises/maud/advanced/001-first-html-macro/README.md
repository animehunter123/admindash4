
# Maud 001 - Your First html! Macro

> Track: Maud · Exercise 1 of 25 · Hints only - no solutions.

## Concept

Maud renders HTML from Rust syntax inside html! { ... }: elements are bare names, text is string literals, and the result is a Markup value (which axum returns directly as HTML). No template files, no runtime parsing.

## Task

Render a page fragment: an h1 "admindash", a p with a sentence, and an a linking to "/board" labeled "Message Board". Return it from fn home() -> Markup.

## Starter snippet

```rust
use maud::{html, Markup};
fn home() -> Markup {
    // TODO
    todo!()
}
```

## Hints

- Elements: h1 { "text" } - braces hold children.
- Multiple top-level nodes are fine inside one html! block.

## Check yourself

home() renders the three elements in order.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


