
# Maud 003 - Splicing Variables & Expressions

> Track: Maud · Exercise 3 of 25 · Hints only - no solutions.

## Concept

Any Rust expression in ( ... ) is evaluated and rendered (its type needs Render; strings, numbers, &str qualify). Expressions can be method calls, arithmetic, or function results.

## Task

Render a board header: given count: usize and user: &str, show h2 { (user) "'s board" } style heading and p { (count) " posts - page " (count / 20 + 1) }. Also splice a helper fn result fn shout(s:&str)->String.

## Starter snippet

```rust
use maud::{html, Markup};
fn header(user: &str, count: usize) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Adjacent splices and literals concatenate in output.
- Numbers render without extra formatting - format! first if you need padding.

## Check yourself

Header shows the computed page number and shouted text.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


