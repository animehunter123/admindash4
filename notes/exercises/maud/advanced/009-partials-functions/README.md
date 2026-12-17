
# Maud 009 - Partials: Functions Returning Markup

> Track: Maud · Exercise 9 of 25 · Hints only - no solutions.

## Concept

A 'partial' is just a function returning Markup, called by splicing its result: (badge("Admin")). No registration, no include syntax - ordinary Rust composition.

## Task

Write fn badge(text: &str) -> Markup (a span.badge) and fn avatar_letter(name: &str) -> Markup (first letter in a span). Use both inside a user-chip partial that composes them.

## Starter snippet

```rust
use maud::{html, Markup};
fn badge(text: &str) -> Markup { html!{ span.badge { (text) } } }
// TODO: avatar_letter + user_chip composing both
```

## Hints

- Splice a Markup value the same way as a string: (badge("x")).
- Markup is already rendered-safe; splicing it does not double-escape.

## Check yourself

user_chip output contains badge and avatar markup inline.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


