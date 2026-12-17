
# 081 — Assert the Interesting Bit

## Concept

Tests can assert rendered output contains a fragment instead of matching the whole string.

## Task

Write tests for a badge function using .contains() to check the label and class appear, so harmless markup tweaks elsewhere do not break the suite.

## Starter

```rust
use maud::{html, Markup};
fn badge(text: &str) -> Markup { html! { span.badge { (text) } } }
#[test]
fn badge_contents() {
    // TODO: let out = badge("New").into_string(); assert!(out.contains(...))
}
```

## Hints

- into_string() first, then assert on the String.
- Check two fragments: the class attribute and the text.
- Contains-style tests trade exactness for robustness — use both styles across a suite.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


