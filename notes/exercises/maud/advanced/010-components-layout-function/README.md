
# Maud 010 - Components: A Layout Function

> Track: Maud · Exercise 10 of 25 · Hints only - no solutions.

## Concept

A page layout is a function taking a title and body Markup, returning the full document skeleton (head, nav, main, footer) - admindash4's shell works this way. DOCTYPE comes from maud's constant.

## Task

Write fn layout(title: &str, body: Markup) -> Markup producing (maud::DOCTYPE), html/head with (title), a header nav, main { (body) }, and a footer. Render two different 'pages' through it.

## Starter snippet

```rust
use maud::{html, Markup, DOCTYPE};
fn layout(title: &str, body: Markup) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Splice DOCTYPE first: (DOCTYPE).
- body is Markup - splice it, do not re-wrap it in html!.

## Check yourself

Both pages share identical chrome with different titles/bodies.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


