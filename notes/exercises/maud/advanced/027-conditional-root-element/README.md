
# 027 — One Component, Two Roots

## Concept

@if at the top level of html! can choose the root element itself — a linked card versus a plain card — while sharing the inner markup via a partial.

## Task

Make a result_card component that renders as an <a> when an href is present and as an <article> when it isn't, without duplicating the title/snippet markup. Factor the shared inside into its own small function first, then branch.

## Starter

```rust
use maud::{html, Markup};
fn card_inner(title: &str, snippet: &str) -> Markup { html! { h3 { (title) } p { (snippet) } } }
fn result_card(title: &str, snippet: &str, href: Option<&str>) -> Markup {
    // TODO: @if let Some branch to a, else branch to article
    todo!()
}
```

## Hints

- @if let Some(h) = href { a href=(h) { (card_inner(...)) } } mirrors Rust pattern matching.
- Duplicating the inner markup in both branches defeats the exercise — splice the partial.
- Attributes differ per root (href only on the link) — that's fine, they're different elements.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


