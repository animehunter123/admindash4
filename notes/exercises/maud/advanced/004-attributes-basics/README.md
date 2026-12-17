
# Maud 004 - Attributes: Basics

> Track: Maud · Exercise 4 of 25 · Hints only - no solutions.

## Concept

Attributes follow the element name: a href="/board" class="nav" { "Board" }. Values can be literals or spliced expressions. Attribute order in output follows source order.

## Task

Render a nav link with a dynamic href (variable), a static class, and a title attribute from a variable. Also an input with type="text", name="q", and a placeholder.

## Starter snippet

```rust
use maud::{html, Markup};
fn nav_link(href: &str, tip: &str) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Dynamic attribute: href=(href).
- Input is a void element - write it without a children block.

## Check yourself

Link and input render with all attributes present and correct.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


