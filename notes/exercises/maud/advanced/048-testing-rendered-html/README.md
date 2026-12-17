
# 048 — Testing Strings of HTML

## Concept

Markup::into_string() turns a component into a String your tests can assert on with contains / exact equality — the unit test story for templates.

## Task

Write a test suite for a badge component: exact-string equality for the simplest case, contains-assertions for variants (pinned shows 📌, hidden renders nothing/empty), and a count assertion that a list component renders exactly N <li> by counting substring occurrences. Note in a comment which assertions would be brittle against whitespace changes.

## Starter

```rust
use maud::{html, Markup};
fn badge(label: &str, pinned: bool) -> Markup { html! { span.badge { (label) @if pinned { " 📌" } } } }
#[cfg(test)] mod tests { use super::*; #[test] fn badge_plain() { /* TODO */ } }
```

## Hints

- let s = badge("New", false).into_string(); then assert!(s.contains(...)).
- Count occurrences with s.matches("<li>").count().
- Exact equality is strongest but brittle; reserve it for tiny, stable components.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


