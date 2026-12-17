
# 066 — Section, But Only If

## Concept

Whole sections are wrapped in @if so empty features vanish from the page.

## Task

Given an optional announcement string, render a section.announce only when it is Some — no empty banner haunting the homepage.

## Starter

```rust
use maud::{html, Markup};
fn announce(msg: Option<&str>) -> Markup {
    // TODO: @if let Some(m) = msg { section }
}
```

## Hints

- Wrap the entire section element inside the conditional block.
- Splice the bound message inside a p in the section.
- Test None produces an empty string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


